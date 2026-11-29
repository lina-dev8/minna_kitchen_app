import {config, getCookie, oauthCookie, sessionCookie, randomSecret, sha} from '../../../edge/auth.js';
const back = (origin, path, cookies = []) => {
  const headers = new Headers({'Location': origin + path, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'});
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, {status: 303, headers});
};
export async function onRequestGet({request, env}) {
  const c = config(env, request);
  const origin = new URL(request.url).origin;
  if (!c) return back(origin, '/?authError=config');
  const clearFlow = oauthCookie('', 0);
  const rawFlow = getCookie(request, 'mk_oauth', 'flow');
  if (!rawFlow) return back(c.origin, '/?authError=flow', [clearFlow]);
  let row;
  try {
    // Atomic consume ensures the same callback/flow cannot be replayed.
    row = await c.db.prepare(
      'DELETE FROM app_oauth_flows WHERE flow_hash = ? RETURNING verifier, return_path, previous_session_hash, expires_at_ms'
    ).bind(await sha(rawFlow)).first();
  } catch { return back(c.origin, '/?authError=storage', [clearFlow]); }
  if (!row || row.expires_at_ms <= Date.now()) return back(c.origin, '/?authError=expired', [clearFlow]);
  const params = new URL(request.url).searchParams;
  const code = params.get('code');
  if (params.has('error') || !code || code.length > 4096) return back(c.origin, '/?authError=cancelled', [clearFlow]);
  let phase = 'token';
  try {
    let tokenResponse;
    try {
      tokenResponse = await fetch(c.supabase + '/auth/v1/token?grant_type=pkce', {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(12000),
        headers: {'apikey':c.key, 'Content-Type':'application/json'},
        body: JSON.stringify({auth_code: code, code_verifier: row.verifier})
      });
    } catch (e) {
      throw Object.assign(Error('TOKEN_CONNECTION'), {
        safeAuthError: e?.name === 'TimeoutError' || e?.name === 'AbortError'
          ? 'token_timeout' : 'token_network'
      });
    }
    if (!tokenResponse.ok) {
      // Supabase GoTrue responds with a machine-readable code. Whitelist it:
      // never include the auth code, token, email, request or raw response in URLs/logs.
      let providerCode = '';
      try {
        const err = await tokenResponse.json();
        const candidate = String(err.error_code || err.code || '');
        const safe = new Set([
          'bad_code_verifier', 'flow_state_not_found', 'flow_state_expired',
          'validation_failed', 'invalid_credentials', 'bad_jwt',
          'over_request_rate_limit', 'unexpected_failure'
        ]);
        if (safe.has(candidate)) providerCode = candidate;
      } catch {}
      const status = [301,302,303,307,308,400,401,403,404,422,429,500,502,503].includes(tokenResponse.status)
        ? tokenResponse.status : 'other';
      throw Object.assign(Error('TOKEN_EXCHANGE'), {
        safeAuthError: 'token_' + status + (providerCode ? '_' + providerCode : '')
      });
    }
    const token = await tokenResponse.json();
    if (typeof token.access_token !== 'string' || !token.access_token)
      throw Object.assign(Error('NO_TOKEN'), {safeAuthError:'token_missing_access_token'});
    phase = 'user';
    // The HTTPS PKCE token exchange is performed server-to-server against our
    // configured Supabase project. Its signed-in user payload is supplied by
    // Supabase itself, not by browser input. Prefer it over a redundant GET
    // /auth/v1/user, which may fail independently after a successful exchange.
    const isVerifiedGoogle = u => (
      u && typeof u.id === 'string' && u.id.length > 0 &&
      typeof u.email === 'string' && u.email.includes('@') &&
      typeof u.email_confirmed_at === 'string' &&
      Number.isFinite(Date.parse(u.email_confirmed_at)) &&
      u.is_anonymous !== true &&
      (Array.isArray(u.identities) && u.identities.some(i => i?.provider === 'google') ||
       u.app_metadata?.provider === 'google' ||
       Array.isArray(u.app_metadata?.providers) && u.app_metadata.providers.includes('google'))
    );
    let user = token.user;
    if (!isVerifiedGoogle(user)) {
      // Compatibility fallback for projects whose token response omits profile data.
      let userResponse;
      try {
        userResponse = await fetch(c.supabase + '/auth/v1/user', {
          redirect:'manual', signal:AbortSignal.timeout(12000),
          headers: {'apikey':c.key,'Authorization':'Bearer ' + token.access_token}
        });
      } catch (error) {
        throw Object.assign(Error('VERIFY_CONNECTION'), {
          safeAuthError: error?.name === 'TimeoutError' || error?.name === 'AbortError'
            ? 'user_timeout' : 'user_network'
        });
      }
      if (!userResponse.ok)
        throw Object.assign(Error('VERIFY_FAILED'), {safeAuthError:'user_http_' + userResponse.status});
      user = await userResponse.json();
    }
    phase = 'identity';
    if (!isVerifiedGoogle(user)) throw Error('IDENTITY_NOT_GOOGLE');
    phase = 'database';
    const account = await sha('supabase:' + c.supabase + ':' + user.id);
    const sessionRaw = randomSecret('session'), sessionHash = await sha(sessionRaw);
    const now = Date.now();
    let memberships = '{}';
    if (row.previous_session_hash) {
      const prior = await c.db.prepare(
        'SELECT memberships_json FROM app_sessions WHERE session_hash = ? AND revoked_at_ms IS NULL AND expires_at_ms > ?'
      ).bind(row.previous_session_hash, now).first();
      if (prior) memberships = prior.memberships_json;
    }
    const name = String(user.user_metadata?.full_name || user.user_metadata?.name || '').slice(0, 35);
    const batch = [
      c.db.prepare(
        'INSERT INTO app_accounts(id, provider, provider_subject, email, email_verified, display_name, disabled, created_at_ms, updated_at_ms) ' +
        'VALUES(?, ?, ?, ?, 1, ?, 0, ?, ?) ' +
        'ON CONFLICT(id) DO UPDATE SET email = excluded.email, email_verified = 1, updated_at_ms = excluded.updated_at_ms'
      ).bind(account, 'supabase:' + c.supabase, user.id, user.email, name, now, now),
      c.db.prepare(
        'INSERT INTO app_sessions(session_hash, session_id, account_id, memberships_json, created_at_ms, expires_at_ms, revoked_at_ms) VALUES(?,?,?,?,?,?,NULL)'
      ).bind(sessionHash, crypto.randomUUID(), account, memberships, now, now + 43200000)
    ];
    await c.db.batch(batch);
    return back(c.origin, row.return_path || '/?account=1', [clearFlow, sessionCookie(sessionRaw)]);
  } catch (error) {
    // Only emit a fixed stage or whitelisted upstream error code.
    const safe = /^(?:token_(?:(?:301|302|303|307|308|400|401|403|404|422|429|500|502|503|other)(?:_[a-z_]+)?|missing_access_token|network|timeout)|user_(?:http_[1-5][0-9]{2}|network|timeout))$/
      .test(String(error?.safeAuthError || '')) ? error.safeAuthError : phase;
    return back(c.origin, '/login.html?authError=' + safe, [clearFlow]);
  }
}
