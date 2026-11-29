// Cloudflare Pages Functions staging probe.
// This MUST remain HTTP 503 until authentication and all business APIs are migrated.
// app.js treats any HTTP 2xx from /api/health as an active multi-user backend;
// returning 200 prematurely would make the frontend call APIs that do not exist.
export async function onRequestGet({env}) {
  const required = ["app_accounts", "app_events", "app_sessions", "app_oauth_flows"];
  let database = "binding_missing";
  let tables = [];
  if (env.DB && typeof env.DB.prepare === "function") {
    try {
      const found = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('app_accounts', 'app_events', 'app_sessions', 'app_oauth_flows')"
      ).all();
      tables = (found.results || []).map(row => row.name);
      database = "connected";
    } catch {
      database = "query_failed";
    }
  }
  return new Response(JSON.stringify({
    ok: false,
    status: "backend_migration_in_progress",
    database,
    tablesReady: required.every(name => tables.includes(name)),
    googleEnvironmentPresent: Boolean(
      env.SUPABASE_URL && (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY)
    )
  }), {
    status: 503,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
