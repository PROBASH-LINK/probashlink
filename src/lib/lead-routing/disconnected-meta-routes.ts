const retiredEndpoints = new Set([
  '/api/cron/lead-routing',
  '/api/apply',
  '/api/cron/medical-slips',
  '/api/cron/medical-receipts',
  '/api/cron/marketplace-communication',
  '/api/lead-routing/whatsapp-delivery',
  '/api/admin/ai/ayman/whatsapp-connect',
  '/api/cron/whatsapp-warning',
  '/api/send-whatsapp',
  '/api/whatsapp-official/send',
]);

const retiredApi = /^\/api\/(?:lead-routing|lead-center|live-chat|website-chat|follow-ups|admin\/lead-routing|marketplace\/inquiries)(?:\/|$)/;
const retiredAgencyApi = /^\/api\/companies\/[^/]+\/(?:chat-inbox|lead-center|lead-chat|followups|send)(?:\/|$)/;
const retiredPage = /^\/(?:admin\/lead-routing|management\/lead-inbox|management\/dashboard\/(?:my-leads|lead-center|whatsapp-chat|follow-ups)|upgrade-preview\/staff-inbox)(?:\/|$)/;
const retiredAgencyModule = new Set(['leads', 'inbox', 'chats', 'followups']);

export function disconnectedMetaRoute(path: string, query?: URLSearchParams): boolean {
  const pathname = path.replace(/\/$/, '');
  if (pathname === '/api/live-chat/team') return false;
  if (/^\/api\/companies\/[^/]+\/read-model$/.test(pathname) &&
      ['lead-inbox','chat','chat-inbox','chat-receipts'].includes(query?.get('view') ?? '')) return true;
  return retiredEndpoints.has(pathname) || retiredApi.test(pathname) || retiredAgencyApi.test(pathname) ||
    /^\/api\/(?:cron\/(?:lead-automation|followup-reminders)|lead\/(?:assign|remote-apply|recycle|reassign-sla|follow-up-action|update-status|call-log))(?:\/|$)/.test(pathname);
}

export function retiredCommunicationPage(path: string, query: URLSearchParams): boolean {
  if (retiredPage.test(path)) return true;
  const pathname = path.replace(/\/$/, '');
  if (pathname === '/admin' && query.get('view') === 'inbox') return true;
  return /^\/management\/(?:companies|agencies)\/[^/]+$/.test(pathname) &&
    retiredAgencyModule.has(query.get('module') ?? '');
}
