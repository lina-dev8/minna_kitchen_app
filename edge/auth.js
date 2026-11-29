// Cloudflare Pages Functions-only Google auth helpers.
// No Node server, in-memory OAuth state, or local filesystem.
const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
export const sha = async x => hex(await crypto.subtle.digest('SHA-256', enc.encode(String(x))));
const bytes = n => { const b = new Uint8Array(n); crypto.getRandomValues(b); return b; };
export const randomSecret = prefix => prefix + '_' + hex(bytes(32));
export const verifier = () => btoa(String.fromCharCode(...bytes(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
export const challenge = async value => {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value)));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};
export const json = (value, status = 200, headers = {}) =>
  new Response(JSON.stringify(value), {status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', ...headers
  }});
export const fail = (code, status = 403) => json({error: code, code}, status);
export const oauthCookie = (value, maxAge = 300) =>
  'mk_oauth=' + value + '; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge;
export const sessionCookie = (value, maxAge = 43200) =>
  'mk_session=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
export const getCookie = (request, key, prefix) => {
  const values = (request.headers.get('Cookie') || '').split(';').map(x => x.trim())
    .filter(x => x.startsWith(key + '=')).map(x => x.slice(key.length + 1));
  const value = values.length === 1 ? values[0] : '';
  return new RegExp('^' + prefix + '_[a-f0-9]{64}$').test(value) ? value : '';
};
export const config = (env, request) => {
  if (!env.DB || typeof env.DB.prepare !== 'function') return null;
  if (!(env.APP_ORIGIN && env.SUPABASE_URL && (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY))) return null;
  let origin, sb;
  try {
    origin = new URL(env.APP_ORIGIN);
    sb = new URL(env.SUPABASE_URL);
  } catch { return null; }
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/' ||
      origin.origin !== new URL(request.url).origin) return null;
  if (sb.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.(co|in)$/.test(sb.hostname) ||
      !['/', '/rest/v1', '/rest/v1/'].includes(sb.pathname) || sb.search || sb.hash) return null;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
  if (typeof key !== 'string' || key.startsWith('sb_secret_')) return null;
  return {db: env.DB, origin: origin.origin, supabase: sb.origin, key};
};
export const allowedReturnPath = value => {
  try {
    const u = new URL(value || '/', 'https://local.invalid');
    if (u.origin !== 'https://local.invalid' || !['/', '/index.html', '/auth-preview.html'].includes(u.pathname)) return '/?account=1';
    const p = new URLSearchParams();
    for (const key of ['e', 'page', 'invite', 'activity']) {
      const v = u.searchParams.get(key); if (v && v.length <= 512) p.set(key, v);
    }
    p.set('account', '1');
    return u.pathname + '?' + p.toString();
  } catch { return '/?account=1'; }
};
export const requireOrigin = request =>
  request.headers.get('Origin') === new URL(request.url).origin;
export const liveSession = async (db, request) => {
  const raw = getCookie(request, 'mk_session', 'session');
  if (!raw) return null;
  const sessionHash = await sha(raw);
  const record = await db.prepare(
    'SELECT s.*, a.email, a.display_name, a.provider, a.email_verified, a.disabled FROM app_sessions s ' +
    'LEFT JOIN app_accounts a ON a.id = s.account_id WHERE s.session_hash = ?'
  ).bind(sessionHash).first();
  if (!record || record.revoked_at_ms != null || record.expires_at_ms <= Date.now() ||
      !record.account_id || !record.email_verified || record.disabled) return null;
  return {raw, hash: sessionHash, record};
};
export const csrf = async raw => {
  const key = await crypto.subtle.importKey('raw', enc.encode(raw), {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode('minna-csrf-v1')));
};
export const checkCsrf = async (request, session) => {
  if (!session) return false;
  return request.headers.get('X-CSRF-Token') === await csrf(session.raw);
};
