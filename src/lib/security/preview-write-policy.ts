/** Shared policy: preview reads and local drafts are allowed; business writes are not. */
export const previewWriteCode = 'PREVIEW_READ_ONLY';
export const previewWriteMessage = 'Preview only. Sending and saving are disabled; your draft is kept.';
export function previewRuntime(env: Record<string, string | undefined>) {
  return env.APP_ENV === 'isolated' || env.UPGRADE_PREVIEW === 'true';
}
export function previewActionAllowed(preview: boolean, domain: 'team' | 'workspace', action: string) {
  if (!preview) return true;
  return (domain === 'team' ? ['group_list', 'reactions', 'counts'] : ['list', 'counts', 'health', 'customer']).includes(action);
}
/** Default deny for POST reads too: each exception must name its exact read action. */
export async function previewRequestAllowed(request: Request, preview: boolean) {
  if (!preview) return true;
  const path = new URL(request.url).pathname.replace(/\/$/, '');
  if (path.startsWith('/api/cron/')) return false;
  const method = request.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;
  // The loopback handler requires the real Master, an expiring, project-bound authorization and exactly one journal event.
  if (method === 'POST' && /^\/api\/preview\/company-connection\/(thawabet|srp|mahmuda|ayman)\/master$/.test(path)) return true;
  // Owner commands only read records and produce signed drafts. Execution routes stay blocked.
  if (method === 'POST' && ['/api/ai-center/command', '/api/admin/ai/thawabet/command','/api/admin/ai/srp/command','/api/admin/ai/mahmuda/command','/api/admin/ai/ayman/command'].includes(path)) return true;
  if (method === 'POST' && path === '/api/live-chat/team') {
    try {
      const body = await request.clone().json();
      return body?.action === 'group_list' || body?.action === 'reactions';
    } catch { return false; }
  }
  // Normal login/session refresh uses the isolated Auth transport, not business APIs.
  return false;
}
export function previewBlockedResponse() {
  return Response.json({ error: previewWriteCode, code: previewWriteCode, message: previewWriteMessage },
    { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
}
