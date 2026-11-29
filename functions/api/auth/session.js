import {config, fail, json, liveSession, csrf} from '../../../edge/auth.js';
export async function onRequestGet({request, env}) {
  const c = config(env, request); if (!c) return fail('AUTH_CONFIGURATION_MISSING', 503);
  try {
    const s = await liveSession(c.db, request);
    if (!s) return json({authenticated:false, csrf:null, expiresAt:null, user:null, sessions:[], events:[]});
    const {record:r} = s;
    const all = await c.db.prepare(
      'SELECT session_id, created_at_ms, expires_at_ms FROM app_sessions ' +
      'WHERE account_id = ? AND revoked_at_ms IS NULL AND expires_at_ms > ? ORDER BY created_at_ms DESC LIMIT 20'
    ).bind(r.account_id, Date.now()).all();
    return json({
      authenticated:true, csrf:await csrf(s.raw), expiresAt:r.expires_at_ms,
      user:{id:r.account_id, email:r.email, emailVerified:true, displayName:r.display_name},
      sessions:(all.results || []).map(x=>({id:x.session_id, current:x.session_id === r.session_id,
        createdAt:x.created_at_ms, expiresAt:x.expires_at_ms})),
      // Activity listing remains disabled until the D1 event business APIs are migrated.
      events:[]
    });
  } catch { return fail('AUTH_STORAGE_NOT_READY', 503); }
}
