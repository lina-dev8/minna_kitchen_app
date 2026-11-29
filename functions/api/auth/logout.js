import {config, fail, json, liveSession, checkCsrf, requireOrigin, sessionCookie} from '../../../edge/auth.js';
export async function onRequestPost({request, env}) {
  if (!requireOrigin(request)) return fail('ORIGIN_DENIED', 403);
  const c = config(env, request); if (!c) return fail('AUTH_CONFIGURATION_MISSING', 503);
  try {
    const s = await liveSession(c.db, request);
    if (s && !(await checkCsrf(request, s))) return fail('CSRF_FAILED', 403);
    if (s) await c.db.prepare('DELETE FROM app_sessions WHERE session_hash = ?').bind(s.hash).run();
    return json({ok:true}, 200, {'Set-Cookie':sessionCookie('',0)});
  } catch { return fail('AUTH_STORAGE_NOT_READY', 503); }
}
