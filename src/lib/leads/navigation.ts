export const leadInboxPath = '/management/dashboard/whatsapp-chat';

function leadId(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value);
  if (!/^[0-9]+$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

export function leadInboxHref(id?: number | string | null, action?: string | null): string {
  const query = new URLSearchParams({ view: 'leads' });
  const selected = leadId(id);
  if (selected) {
    query.set('lead', selected);
    if (action === 'call') query.set('action', 'call');
  }
  return `${leadInboxPath}?${query}`;
}

// Older staff alerts, saved links and approved Meta templates keep this route.
// Only carry the selected record and recognized intent into the shared inbox.
export function legacyLeadInboxHref(params: Record<string, string | string[] | undefined>): string {
  return leadInboxHref(leadId(params.id ?? params.lead), typeof params.action === 'string' ? params.action : null);
}
