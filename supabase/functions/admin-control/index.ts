import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY")!;
const OWNER_ID = "4482b6fe-ee3f-4ab0-9564-a00a79e3689c";
const ALLOWED_ORIGINS = new Set(["https://kodelith.github.io", "https://save-codes.github.io", "http://localhost:3000", "http://127.0.0.1:3000"]);

function headers(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://kodelith.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function reply(status: number, body: Record<string, unknown>, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

Deno.serve(async (req: Request) => {
  const cors = headers(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." }, cors);

  let stage = "authorization";
  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return reply(401, { error: "Sign in required." }, cors);

    const authClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user || user.id !== OWNER_ID || user.app_metadata?.role !== "admin") {
      return reply(403, { error: "Admin access only." }, cors);
    }

    stage = "admin client";
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "overview";

    if (action === "feedback") {
      stage = "loading user feedback";
      const { data: feedback, error: feedbackError } = await admin
        .from("kodelith_feedback")
        .select("id,user_id,category,message,page_context,created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (feedbackError) throw feedbackError;
      const userIds = [...new Set((feedback || []).map((item: any) => item.user_id))];
      const { data: feedbackProfiles, error: profilesError } = userIds.length
        ? await admin.from("profiles").select("id,username,display_name").in("id", userIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;
      const byId = new Map((feedbackProfiles || []).map((profile: any) => [profile.id, profile]));
      return reply(200, {
        ok: true,
        feedback: (feedback || []).map((item: any) => ({
          ...item,
          username: byId.get(item.user_id)?.username || "unknown",
          display_name: byId.get(item.user_id)?.display_name || "",
        })),
      }, cors);
    }

    if (action === "overview" || action === "users") {
      stage = "overview database queries";
      const [
        { count: projectCount, error: projectError },
        { count: deploymentCount, error: deploymentError },
        { count: trashCount, error: trashError },
      ] = await Promise.all([
        admin.from("projects").select("id", { count: "exact", head: true }),
        admin.from("orbit_deployments").select("id", { count: "exact", head: true }),
        admin.from("trash_items").select("id", { count: "exact", head: true }),
      ]);
      const failure = projectError || deploymentError || trashError;
      if (failure) throw failure;

      stage = "loading profiles";
      const profiles: any[] = [];
      for (let offset = 0; offset < 100000; offset += 500) {
        const { data, error } = await admin
          .from("profiles")
          .select("id,username,display_name,created_at")
          .order("created_at", { ascending: false })
          .range(offset, offset + 499);
        if (error) throw error;
        const batch = data || [];
        profiles.push(...batch);
        if (batch.length < 500) break;
        if (offset >= 99500) throw new Error("Account list exceeded the safe pagination limit.");
      }

      stage = "loading authentication accounts";
      const authRows: any[] = [];
      for (let page = 1; page <= 1000; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
        if (error) throw error;
        const batch = data?.users || [];
        authRows.push(...batch);
        if (batch.length < 100) break;
        if (page === 1000) throw new Error("Authentication account list exceeded the safe pagination limit.");
      }

      const authById = new Map(authRows.map((item: any) => [item.id, item]));
      const rows = profiles.map((profile: any) => {
        const authUser: any = authById.get(profile.id);
        const bannedUntil = authUser?.banned_until || null;
        return {
          id: profile.id,
          username: profile.username,
          display_name: profile.display_name || "",
          created_at: profile.created_at,
          banned: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
          banned_until: bannedUntil,
          last_sign_in_at: authUser?.last_sign_in_at || null,
          is_admin: authUser?.app_metadata?.role === "admin",
        };
      });

      return reply(200, {
        ok: true,
        stats: { users: profiles.length, projects: projectCount || 0, deployments: deploymentCount || 0, trash_items: trashCount || 0 },
        users: rows,
      }, cors);
    }

    if (action === "create-invite") {
      stage = "creating account invite";
      const username = typeof body.username === "string" ? body.username.trim() : "";
      if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return reply(400, { error: "Username must be 3–24 letters, numbers or underscores." }, cors);
      const usernameKey = username.toLowerCase();
      const { data: existing, error: existingError } = await admin.from("profiles").select("id").eq("username_key", usernameKey).maybeSingle();
      if (existingError) throw existingError;
      if (existing) return reply(409, { error: "That username is already registered." }, cors);
      const { error: inviteError } = await admin.from("account_invites").upsert({ username, username_key: usernameKey }, { onConflict: "username_key" });
      if (inviteError) throw inviteError;
      return reply(200, { ok: true, username }, cors);
    }

    if (action === "set-ban") {
      stage = "updating account status";
      const targetId = typeof body.userId === "string" ? body.userId : "";
      const banned = body.banned;
      const durationHours = Number(body.durationHours);
      if (!targetId || targetId === OWNER_ID || typeof banned !== "boolean") {
        return reply(400, { error: "Invalid target account or ban action." }, cors);
      }
      if (banned && (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 8760)) {
        return reply(400, { error: "Ban duration must be a whole number of hours from 1 to 8760." }, cors);
      }

      const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
      if (targetError || !target.user) return reply(404, { error: "Account not found." }, cors);
      if (target.user.app_metadata?.role === "admin") {
        return reply(403, { error: "Admin accounts cannot be changed here." }, cors);
      }

      const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(targetId, {
        ban_duration: banned ? durationHours + "h" : "none",
      });
      if (updateError) throw updateError;
      return reply(200, {
        ok: true,
        userId: targetId,
        banned,
        banned_until: updated?.user?.banned_until || null,
      }, cors);
    }

    if (action === "password-reset-list") {
      stage = "loading password reset requests";
      const { data: requests, error } = await admin.from("kodelith_password_reset_requests")
        .select("id,username_key,status,created_at,expires_at")
        .in("status", ["pending", "pin_issued"])
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return reply(200, { ok: true, requests: requests || [] }, cors);
    }

    if (action === "password-reset-issue") {
      stage = "issuing password reset PIN";
      const requestId = typeof body.requestId === "string" ? body.requestId : "";
      if (!requestId) return reply(400, { error: "Reset request is missing." }, cors);
      const { data: request, error } = await admin.from("kodelith_password_reset_requests")
        .select("id,username_key,status,expires_at")
        .eq("id", requestId).in("status", ["pending", "pin_issued", "expired"]).maybeSingle();
      if (error || !request || (request.status === "pending" && new Date(request.expires_at || 0).getTime() < Date.now()) || (request.status === "pin_issued" && new Date(request.expires_at || 0).getTime() > Date.now())) {
        return reply(400, { error: "This reset request has expired or already has an active PIN." }, cors);
      }
      const { data: profile, error: profileError } = await admin.from("profiles")
        .select("username").eq("username_key", request.username_key).maybeSingle();
      if (profileError || !profile) return reply(404, { error: "Account not found." }, cors);
      const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
      const pinHash = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
      const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
      const { error: updateError } = await admin.from("kodelith_password_reset_requests")
        .update({ status: "pin_issued", pin_hash: pinHash, expires_at: expiresAt, issued_at: new Date().toISOString(), attempts: 0 })
        .eq("id", requestId).eq("status", "pending");
      if (updateError) throw updateError;
      return reply(200, { ok: true, username: profile.username, pin, expiresAt }, cors);
    }

    return reply(400, { error: "Unknown admin action." }, cors);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error ?? "Unknown error");
    console.error("Admin control failed at " + stage + ":", JSON.stringify(error));
    return reply(500, { error: "Admin request failed during " + stage + ".", detail: detail || "The backend returned an empty error message." }, cors);
  }
});