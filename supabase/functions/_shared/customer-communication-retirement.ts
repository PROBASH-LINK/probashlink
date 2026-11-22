const retiredRoutes = new Set([
  'apply', 'website', 'chat', 'chat-reaction', 'chat-attachment', 'chat-media',
  'routed-reply', 'routed-media',
]);

const retiredActions = new Set([
  'conversations', 'takeover', 'upload-whatsapp-media', 'send-whatsapp-message',
  'manual-send', 'whatsapp-setup-apply', 'facebook-setup-apply',
]);

export function retiredCustomerRoute(url: URL): boolean {
  return retiredRoutes.has(url.pathname.split('/').filter(Boolean).at(-1) ?? '');
}

export function retiredCustomerAction(action: unknown): boolean {
  return typeof action === 'string' && retiredActions.has(action);
}

export function retiredCustomerNotification(kind: unknown): boolean {
  return kind === 'lead_alert' || kind === 'followup';
}

export function retiredCustomerResponse(): Response {
  return Response.json({error:'LEGACY_CUSTOMER_COMMUNICATION_RETIRED'}, {
    status:410, headers:{'Cache-Control':'no-store'},
  });
}

/** The former AI callback may acknowledge historical WhatsApp delivery receipts. */
export function isHistoricalWhatsAppReceipt(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const envelope = body as {object?: unknown; entry?: unknown};
  if (envelope.object !== 'whatsapp_business_account' || !Array.isArray(envelope.entry) || !envelope.entry.length) return false;

  return envelope.entry.every(entry =>
    Array.isArray(entry?.changes) && entry.changes.length > 0 && entry.changes.every(
      (change: {field?: string; value?: Record<string, unknown>}) => {
        const value = change?.value;
        return change?.field === 'messages' && !!value && !Object.hasOwn(value, 'messages')
          && !Object.hasOwn(value, 'contacts') && Array.isArray(value.statuses) && value.statuses.length > 0;
      },
    ),
  );
}
