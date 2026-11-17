import {sameOrigin} from './policy';

/** Canonical workspace and the supported legacy host; neither grants an account role. */
export const workspaceOrigin = 'https://probashlink.com';
export const legacyWorkspaceOrigin = 'https://alislahint.com';

/** Never let forwarded headers or a mismatched Host widen an origin boundary. */
export function workspaceHostMatches(request: Request): boolean {
  try {
    const url = new URL(request.url);
    if (url.username || url.password) return false;
    const host = request.headers.get('host');
    // Native Request fixtures may omit Host; a supplied Host must match the URL exactly.
    return host === null || host.toLowerCase() === url.host;
  } catch { return false; }
}

/** Resolve only the exact configured application origin or the new canonical workspace. */
export function workspaceRequestOrigin(request: Request, applicationOrigin?: string): string | null {
  if (!workspaceHostMatches(request)) return null;
  const url = new URL(request.url);
  const configured = new URL(applicationOrigin || legacyWorkspaceOrigin);
  if (configured.username || configured.password || configured.search || configured.hash || configured.pathname !== '/') throw Error('APP_ORIGIN_NOT_CONFIGURED');
  if (url.origin === workspaceOrigin || url.origin === configured.origin) return url.origin;
  return null;
}

/** Mutations stay same-origin; both supported hosts do not become cross-origin peers. */
export function workspaceSameOrigin(request: Request, applicationOrigin?: string): boolean {
  if (!workspaceHostMatches(request)) return false;
  // Authenticated read authorization remains at the existing actor/tenant boundary.
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  const origin = workspaceRequestOrigin(request, applicationOrigin);
  return origin !== null && sameOrigin(request, origin);
}

/** The owner/dashboard data transports also require their read Host to be trusted. */
export function workspaceReadOrigin(request: Request, applicationOrigin?: string): boolean {
  const origin = workspaceRequestOrigin(request, applicationOrigin);
  return origin !== null && request.headers.get('sec-fetch-site') !== 'cross-site' &&
    (!request.headers.has('origin') || request.headers.get('origin') === origin);
}
