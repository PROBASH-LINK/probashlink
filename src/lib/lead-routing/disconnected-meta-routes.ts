const retiredEndpoints = new Set([
  '/api/cron/lead-routing',
  '/api/cron/medical-slips',
  '/api/cron/medical-receipts',
  '/api/cron/marketplace-communication',
  '/api/lead-routing/whatsapp-delivery',
  '/api/admin/ai/ayman/whatsapp-connect',
  '/api/cron/whatsapp-warning',
  '/api/send-whatsapp',
  '/api/whatsapp-official/send',
]);

export function disconnectedMetaRoute(path: string): boolean {
  const pathname = path.replace(/\/$/, '');
  return retiredEndpoints.has(pathname) ||
    /^\/api\/lead-routing\/inbox\/[^/]+\/(?:send|page-takeover|whatsapp-takeover|wa-template)$/.test(pathname);
}
