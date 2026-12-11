import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN") || "";
const REPO = "kodelith/kodelith";
const BRANCH = "main";
const BASE = "https://api.github.com";
const ALLOWED_ORIGINS = new Set([
  "https://kodelith.github.io",
  "https://save-codes.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);
function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://kodelith.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
async function github(path: string, init: RequestInit = {}) {
  const r = await fetch(BASE + "/repos/" + REPO + path, {
    ...init,
    headers: {
      "Authorization": "Bearer " + GITHUB_TOKEN,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) { const accepted = r.headers.get("x-accepted-github-permissions") || "not reported"; throw new Error("GitHub API " + path + " (" + r.status + "): " + (body.message || r.statusText) + ". Accepted permissions: " + accepted); }
  return body;
}
async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    ...init,
    headers: {
      "apikey": SERVICE_KEY,
      "Authorization": "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.message || body?.details || "Deployment database request failed (" + r.status + ")");
  return body;
}
function safeFiles(input: unknown[]) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 100) throw new Error("A deployment needs 1–100 files.");
  let total = 0;
  const seen = new Set<string>();
  return input.map((entry: any) => {
    if (!entry || typeof entry.name !== "string" || typeof entry.content !== "string") throw new Error("Invalid deployment file.");
    const name = entry.name.replaceAll("\\", "/").replace(/^\.\//, "");
    const parts = name.split("/");
    if (!name || name.startsWith("/") || parts.some((p: string) => !p || p === "." || p === "..") ||
      parts.some((p: string) => [".git", "node_modules", ".env", "__macosx"].includes(p.toLowerCase())) ||
      /(^|\/)\.env($|\.)/i.test(name)) throw new Error("Blocked unsafe file path: " + name);
    if (seen.has(name)) throw new Error("Duplicate file path: " + name);
    seen.add(name);
    const size = new TextEncoder().encode(entry.content).length;
    if (size > 5 * 1024 * 1024) throw new Error(name + " exceeds 5 MB.");
    total += size;
    if (total > 25 * 1024 * 1024) throw new Error("Deployment exceeds 25 MB.");
    return { name, content: entry.content };
  });
}
async function publish(slug: string, files: {name:string;content:string}[], previousPaths: string[] = []) {
  const ref = await github("/git/ref/heads/" + BRANCH);
  const parent = await github("/git/commits/" + ref.object.sha);
  const blobs = [];
  for (const file of files) {
    const blob = await github("/git/blobs", { method: "POST", body: JSON.stringify({ content: file.content, encoding: "utf-8" }) });
    blobs.push({ path: slug + "/" + file.name, mode: "100644", type: "blob", sha: blob.sha });
  }
  const currentPaths = new Set(files.map(file => file.name));
  const staleEntries = (Array.isArray(previousPaths) ? previousPaths : [])
    .filter(name => typeof name === "string" && name && !currentPaths.has(name) &&
      !name.startsWith("/") && !name.split("/").some(part => !part || part === "." || part === ".."))
    .map(name => ({ path: slug + "/" + name, mode: "100644", type: "blob", sha: null }));
  const tree = await github("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: parent.tree.sha, tree: [...blobs, ...staleEntries] }) });
  const commit = await github("/git/commits", { method: "POST", body: JSON.stringify({ message: "Deploy Kodelith website: " + slug, tree: tree.sha, parents: [parent.sha] }) });
  await github("/git/refs/heads/" + BRANCH, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
}
async function removePublished(slug: string) {
  const ref = await github("/git/ref/heads/" + BRANCH);
  const parent = await github("/git/commits/" + ref.object.sha);
  const treeData = await github("/git/trees/" + parent.tree.sha + "?recursive=1");
  const prefix = slug + "/";
  const removals = (treeData.tree || []).filter((entry: any) => entry.type === "blob" && entry.path.startsWith(prefix))
    .map((entry: any) => ({ path: entry.path, mode: "100644", type: "blob", sha: null }));
  if (!removals.length) return;
  const tree = await github("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: parent.tree.sha, tree: removals }) });
  const commit = await github("/git/commits", { method: "POST", body: JSON.stringify({ message: "Unpublish Kodelith website: " + slug, tree: tree.sha, parents: [parent.sha] }) });
  await github("/git/refs/heads/" + BRANCH, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const cors = corsHeaders(origin);
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return reply({ error: "Sign in to deploy." }, 401);
    const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: ANON_KEY, Authorization: auth } });
    if (!userRes.ok) return reply({ error: "Your session is invalid. Sign in again." }, 401);
    const user = await userRes.json();
    const body = await req.json();
    const slug = String(body.slug || "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) return reply({ error: "Website name must be 3–40 lowercase letters, numbers or hyphens." }, 400);
    if (!GITHUB_TOKEN) return reply({ error: "GitHub publishing is not configured yet. Add GITHUB_TOKEN to Supabase Function Secrets." }, 503);
    const projectId = String(body.projectId || "").slice(0, 100);
    if (!projectId) return reply({ error: "Missing project ID." }, 400);
    const publicUrl = "https://kodelith.github.io/kodelith/" + slug + "/";
    if (body.action === "deploy") {
      const files = safeFiles(body.files);
      if (!files.some(f => f.name.toLowerCase() === "index.html")) return reply({ error: "Add an index.html file at the project root before deploying." }, 400);
      const collision = await db("orbit_deployments?select=id&slug=eq." + encodeURIComponent(slug) + "&project_id=neq." + encodeURIComponent(projectId) + "&limit=1");
      if (collision?.length) return reply({ error: "That website name is already taken. Choose another unique name." }, 409);
      const existing = await db("orbit_deployments?select=id,slug,project_name,storage_prefix,public_url,file_count,file_paths,release_prefixes&user_id=eq." + user.id + "&project_id=eq." + encodeURIComponent(projectId));
      const previous = existing?.[0] || null;
      if (!previous) {
        const ownedDeployments = await db("orbit_deployments?select=id&user_id=eq." + user.id);
        if ((ownedDeployments || []).length >= 3) {
          return reply({ error: "You have used all 3 free website publishing slots. Unpublish one of your websites before publishing another." }, 403);
        }
      }
      const reservation = {
        user_id: user.id, project_id: projectId, project_name: String(body.projectName || "Website").slice(0, 60),
        slug, storage_prefix: slug, public_url: publicUrl, file_count: files.length,
        file_paths: files.map(f => f.name), release_prefixes: [], updated_at: new Date().toISOString()
      };
      const saved = await db("orbit_deployments?on_conflict=user_id,project_id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(reservation)
      });
      try { await publish(slug, files, previous?.slug === slug && Array.isArray(previous.file_paths) ? previous.file_paths : []); }
      catch (publishError) {
        if (previous) await db("orbit_deployments?id=eq." + previous.id, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(previous) });
        else await db("orbit_deployments?user_id=eq." + user.id + "&project_id=eq." + encodeURIComponent(projectId), { method: "DELETE" });
        throw publishError;
      }
      if (previous?.slug && previous.slug !== slug) {
        try { await removePublished(previous.slug); } catch (cleanupError) { console.warn("Old website folder cleanup failed:", cleanupError); }
      }
      return reply({ ok: true, deployment: saved?.[0] || { slug, public_url: publicUrl, file_count: files.length } });
    }
    if (body.action === "unpublish") {
      const rows = await db("orbit_deployments?select=id,slug&user_id=eq." + user.id + "&project_id=eq." + encodeURIComponent(projectId));
      const deployment = rows?.[0];
      if (!deployment) return reply({ error: "This project is not deployed." }, 404);
      await removePublished(deployment.slug);
      await db("orbit_deployments?user_id=eq." + user.id + "&project_id=eq." + encodeURIComponent(projectId), { method: "DELETE" });
      return reply({ ok: true });
    }
    return reply({ error: "Unknown deployment action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Deployment failed.";
    if (/duplicate key|orbit_deployments_slug_global_key/i.test(message)) return reply({ error: "That website name is already taken. Choose another unique name." }, 409);
    return reply({ error: message }, 400);
  }
});