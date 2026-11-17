/** Downstream parser only. Call after the existing Meta signature verification. */
export function parseManualFingerReceipts(body: unknown, now = Date.now()) {
  const obj = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
  const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
  const root = obj(body), out: {p_hash: string; p_provider_id: string; p_phone: string; p_status: string; p_occurred_at: string}[] = [];
  if (root.object !== 'whatsapp_business_account') return out;
  for (const entry of arr(root.entry)) {
    const e = obj(entry); if (e.id !== '1388377416316756') continue;
    for (const change of arr(e.changes)) {
      const c = obj(change), v = obj(c.value);
      if (c.field !== 'messages' || obj(v.metadata).phone_number_id !== '1316430438228100') continue;
      for (const raw of arr(v.statuses)) {
        const s = obj(raw), time = Number(s.timestamp) * 1000;
        if (typeof s.biz_opaque_callback_data !== 'string' || !/^mofa-finger:[a-f0-9]{64}$/.test(s.biz_opaque_callback_data) ||
            typeof s.id !== 'string' || !/^wamid\.[A-Za-z0-9+/=_-]{1,190}$/.test(s.id) ||
            typeof s.recipient_id !== 'string' || !/^[1-9]\d{7,14}$/.test(s.recipient_id) ||
            !['sent', 'delivered', 'read', 'failed'].includes(String(s.status)) || !Number.isFinite(time) || time < 1577836800000 || time > now + 300000) continue;
        out.push({p_hash: s.biz_opaque_callback_data.slice(12), p_provider_id: s.id, p_phone: s.recipient_id, p_status: String(s.status), p_occurred_at: new Date(time).toISOString()});
      }
    }
  }
  return out;
}
