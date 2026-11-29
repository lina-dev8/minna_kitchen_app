import {config, fail, getCookie, json, oauthCookie, randomSecret, requireOrigin, sha, verifier, challenge, allowedReturnPath} from '../../../edge/auth.js';
export async function onRequestPost({request, env}) {
  if (!requireOrigin(request)) return fail('ORIGIN_DENIED', 403);
  const c = config(env, request); if (!c) return fail('AUTH_CONFIGURATION_MISSING', 503);
  let body; try { body = await request.json(); } catch { return fail('INVALID_JSON', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('INVALID_JSON', 400);
  if (body.bindEventId) return fail('EVENT_LINK_MIGRATION_PENDING', 503);
  const flow = randomSecret('flow'), key = await sha(flow), codeVerifier = verifier();
  const now = Date.now();
  try {
    await c.db.prepare('DELETE FROM app_oauth_flows WHERE expires_at_ms <= ?').bind(now).run();
    const active = await c.db.prepare('SELECT COUNT(*) AS n FROM app_oauth_flows').first();
    if ((active?.n || 0) >= 200) return fail('TOO_MANY_LOGIN_FLOWS', 429);
    const prior = getCookie(request, 'mk_session', 'session');
    await c.db.prepare(
      'INSERT INTO app_oauth_flows (flow_hash, verifier, return_path, previous_session_hash, created_at_ms, expires_at_ms) VALUES (?,?,?,?,?,?)'
    ).bind(key, codeVerifier, allowedReturnPath(body.returnTo), prior ? await sha(prior) : null, now, now + 300000).run();
  } catch { return fail('AUTH_STORAGE_NOT_READY', 503); }
  const u = new URL(c.supabase + '/auth/v1/authorize');
  u.searchParams.set('provider', 'google');
  u.searchParams.set('redirect_to', c.origin + '/api/auth/callback');
  u.searchParams.set('code_challenge', await challenge(codeVerifier));
  u.searchParams.set('code_challenge_method', 's256');
  u.searchParams.set('prompt', 'select_account');
  return json({url: u.href}, 200, {'Set-Cookie': oauthCookie(flow)});
}
