// Entry gate for the static UI. This does not replace server-side API authorization.
// If the new production auth backend is not yet configured, preserve the legacy
// public prototype rather than taking the existing site offline.
const params = new URL(location.href).searchParams;
const privateInvitation = Boolean(params.get('e') && params.get('invite'));
async function start() {
  if (!privateInvitation) {
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'same-origin', cache: 'no-store',
        signal: AbortSignal.timeout(5000)
      });
      if (response.ok) {
        const data = await response.json();
        if (!data || !data.user) {
          const error = params.get('authError');
          const redirect = '/login.html' + (error ? '?authError=' + encodeURIComponent(error.slice(0,80)) : '');
          location.replace(redirect);
          return;
        }
      }
    } catch {
      // Existing static prototype remains accessible if backend is unavailable.
    }
  }
  await import('./app.js');
}
start();
