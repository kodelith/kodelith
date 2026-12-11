import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY")!;
const OWNER_ID = "4482b6fe-ee3f-4ab0-9564-a00a79e3689c";
const ALLOWED_ORIGINS = new Set(["https://kodelith.github.io", "https://save-codes.github.io", "http://localhost:3000", "http://127.0.0.1:3000"]);

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://kodelith.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function reply(status: number, body: Record<string, unknown>, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers });
}
function validUsername(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_]{3,24}$/.test(value.trim());
}
async function hashPin(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(pin);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req: Request) => {
  const headers = cors(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." }, headers);
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) return reply(500, { error: "Password recovery is unavailable." }, headers);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400, { error: "Invalid request." }, headers);
  const action = typeof body.action === "string" ? body.action : "";
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

  if (action === "request") {
    if (!validUsername(body.username)) return reply(200, { ok: true, message: "If the account exists, a reset request can be reviewed by the Operator." }, headers);
    const usernameKey = body.username.trim().toLowerCase();
    const { data: profile, error: profileError } = await admin.from("profiles").select("id").eq("username_key", usernameKey).maybeSingle();
    if (profileError) return reply(503, { error: "Could not submit the reset request. Try again later." }, headers);
    if (profile) {
      const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { data: recent, error: recentError } = await admin.from("kodelith_password_reset_requests").select("id,status").eq("username_key", usernameKey).gte("created_at", cutoff).in("status", ["pending", "pin_issued"]).gt("expires_at", new Date().toISOString()).limit(1).maybeSingle();
      if (recentError) return reply(503, { error: "Could not submit the reset request. Try again later." }, headers);
      if (!recent) {
        const { error } = await admin.from("kodelith_password_reset_requests").insert({ username_key: usernameKey, status: "pending", expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString() });
        if (error) return reply(503, { error: "Could not submit the reset request. Try again later." }, headers);
      }
    }
    return reply(200, { ok: true, message: "If the account exists, a reset request can be reviewed by the Operator. Ask the Operator for a one-time PIN." }, headers);
  }

  if (action === "reset") {
    const username = validUsername(body.username) ? body.username.trim() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!username || !/^\d{6}$/.test(pin) || password.length < 8 || password.length > 128) {
      return reply(400, { error: "Enter your username, the 6-digit Operator PIN, and a password of at least 8 characters." }, headers);
    }
    const usernameKey = username.toLowerCase();
    const { data: profile, error: profileError } = await admin.from("profiles").select("id").eq("username_key", usernameKey).maybeSingle();
    if (profileError || !profile) return reply(400, { error: "The username or PIN is invalid or expired." }, headers);
    const { data: request, error: requestError } = await admin.from("kodelith_password_reset_requests").select("id,pin_hash,expires_at,attempts,status").eq("username_key", usernameKey).eq("status", "pin_issued").order("issued_at", { ascending: false }).limit(1).maybeSingle();
    if (requestError || !request || !request.pin_hash) return reply(400, { error: "The username or PIN is invalid or expired." }, headers);
    if (new Date(request.expires_at || 0).getTime() < Date.now() || Number(request.attempts) >= 5) {
      await admin.from("kodelith_password_reset_requests").update({ status: "expired" }).eq("id", request.id);
      return reply(400, { error: "The PIN has expired. Ask the Operator for a new one." }, headers);
    }
    const nextAttempts = Number(request.attempts || 0) + 1;
    const suppliedHash = await hashPin(pin);
    if (suppliedHash !== request.pin_hash) {
      await admin.from("kodelith_password_reset_requests").update({ attempts: nextAttempts, status: nextAttempts >= 5 ? "expired" : "pin_issued" }).eq("id", request.id).eq("status", "pin_issued");
      return reply(400, { error: nextAttempts >= 5 ? "Too many incorrect PIN attempts. Ask the Operator for a new PIN." : "The username or PIN is invalid." }, headers);
    }
    const { error: updateError } = await admin.auth.admin.updateUserById(profile.id, { password });
    if (updateError) {
      console.error("Password reset update failed:", updateError.message);
      return reply(503, { error: "Password could not be updated. Please ask the Operator to issue a new PIN." }, headers);
    }
    await admin.from("kodelith_password_reset_requests").update({ status: "completed", used_at: new Date().toISOString(), pin_hash: null }).eq("id", request.id).eq("status", "pin_issued");
    return reply(200, { ok: true, message: "Password updated. You can now sign in with your new password." }, headers);
  }

  if (action === "admin-list" || action === "admin-issue") {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return reply(401, { error: "Operator sign-in required." }, headers);
    const authClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user || user.id !== OWNER_ID || user.app_metadata?.role !== "admin") return reply(403, { error: "Operator access only." }, headers);

    if (action === "admin-list") {
      const { data: requests, error } = await admin.from("kodelith_password_reset_requests").select("id,username_key,status,created_at,expires_at").in("status", ["pending", "pin_issued"]).order("created_at", { ascending: false }).limit(50);
      if (error) return reply(503, { error: "Could not load password reset requests." }, headers);
      return reply(200, { ok: true, requests: requests || [] }, headers);
    }
    const requestId = typeof body.requestId === "string" ? body.requestId : "";
    if (!requestId) return reply(400, { error: "Reset request is missing." }, headers);
    const { data: request, error } = await admin.from("kodelith_password_reset_requests").select("id,username_key,status,expires_at").eq("id", requestId).eq("status", "pending").maybeSingle();
    if (error || !request || new Date(request.expires_at || 0).getTime() < Date.now()) return reply(400, { error: "This reset request has expired or was already handled." }, headers);
    const { data: profile, error: profileError } = await admin.from("profiles").select("username").eq("username_key", request.username_key).maybeSingle();
    if (profileError || !profile) return reply(404, { error: "Account not found." }, headers);
    const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const pinHash = await hashPin(pin);
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
    const { error: updateError } = await admin.from("kodelith_password_reset_requests").update({ status: "pin_issued", pin_hash: pinHash, expires_at: expiresAt, issued_at: new Date().toISOString(), attempts: 0 }).eq("id", requestId).eq("status", "pending");
    if (updateError) return reply(503, { error: "Could not issue a PIN." }, headers);
    return reply(200, { ok: true, username: profile.username, pin, expiresAt }, headers);
  }
  return reply(400, { error: "Unknown action." }, headers);
});
