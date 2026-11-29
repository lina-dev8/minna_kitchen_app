// Production UI access gate. This is NOT a substitute for API authorization.
// Explicit private invitation links keep the guest entry path (B plan).
const params = new URL(location.href).searchParams;
const privateInvitation = Boolean(params.get('e') && params.get('invite'));
async function start() {
  if (!privateInvitation) {
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'same-origin', cache: 'no-store',
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) throw Error('AUTH_UNAVAILABLE');
      const data = await response.json();
      if (!data?.user) {
        const authError = params.get('authError');
        location.replace('/login.html' + (authError ? '?authError=' + encodeURIComponent(authError.slice(0, 60)) : ''));
        return;
      }
    } catch {
      // Fail closed: do not load the general app when identity cannot be verified.
      // Login page displays a configuration error if auth is unavailable.
      const authError = params.get('authError');
      location.replace('/login.html' + (authError ? '?authError=' + encodeURIComponent(authError.slice(0, 60)) : ''));
      return;
    }
  }
  await import('./app.js');
}
start();
