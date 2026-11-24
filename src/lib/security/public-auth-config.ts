export const centralProjectOrigin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const centralBrowserOrigin = 'https://api.probashlink.com';

// The API alias and the canonical project share one session and PKCE cookie.
// Server-side project checks and service-role calls continue to use the canonical origin.
export function browserSupabaseEndpoint(projectUrl: string, websiteHost: string) {
  if (projectUrl === centralProjectOrigin &&
      (websiteHost === 'probashlink.com' || websiteHost === 'www.probashlink.com')) {
    return {url: centralBrowserOrigin, cookieName: 'sb-qxuxaymcsrjpzjserwzd-auth-token'};
  }
  return {url: projectUrl, cookieName: undefined};
}

/** Validate public client configuration before making an authentication request.
 * This is a format/configuration check, not verification of a user or JWT signature.
 * Supabase remains the authority for every key and authenticated session.
 */
export function publicAuthConfiguration(input: {
  url?: string;
  publishableKey?: string;
  anonKey?: string;
}) {
  const key = input.publishableKey?.trim() || input.anonKey?.trim();
  let url: URL;
  try { url = new URL(input.url || ''); } catch { throw Error('AUTH_NOT_CONFIGURED'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/' || !key) {
    throw Error('AUTH_NOT_CONFIGURED');
  }
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key) &&
      !/(?:^|_)(?:placeholder|example|your|replace|changeme)(?:_|$)/i.test(key)) return {url: url.origin, key};
  // Never send a privileged key to browser code, even if placed in a public env var.
  if (key.startsWith('sb_secret_')) throw Error('AUTH_NOT_CONFIGURED');
  try {
    const parts = key.split('.');
    if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw Error();
    const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims: unknown = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)) throw Error();
    const payload = claims as Record<string, unknown>;
    if (payload.role !== 'anon') throw Error();
    const host = url.origin === centralBrowserOrigin ? new URL(centralProjectOrigin).hostname : url.hostname;
    const project = /^([a-z0-9]+)\.supabase\.co$/i.exec(host);
    if (project && payload.ref !== project[1]) throw Error();
  } catch { throw Error('AUTH_NOT_CONFIGURED'); }
  return {url: url.origin, key};
}
