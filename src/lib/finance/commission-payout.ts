export type PayoutItem = {
  passport_id: string;
  commission_id: string | null;
  expected_amount: string;
  expected_staff_name: string;
};
export type PayoutRequest = {
  requestId: string;
  mode: 'unlocked' | 'commission';
  country: string;
  items: PayoutItem[];
};
export type PayoutReceipt = {
  status: 'saved'; operationId: string; company: 'alislah'; country: string;
  notificationVersion: number; total: number; count: number;
  groups: Array<{staffId: number; staffName: string; displayName: string; phone: string | null;
    amount: number; eventKey: string; items: Array<{passportName: string; passportNo: string; amount: number}>}>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id = /^[1-9]\d{0,17}$/;
export function payoutRequest(value: unknown): PayoutRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('INVALID_PAYOUT_REQUEST');
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(k => !['requestId','mode','country','items'].includes(k)) ||
    typeof v.requestId !== 'string' || !uuid.test(v.requestId) || typeof v.mode !== 'string' || !['unlocked','commission'].includes(v.mode) ||
    typeof v.country !== 'string' || !v.country.trim() || v.country !== v.country.trim() || v.country.length > 80 ||
    !Array.isArray(v.items) || v.items.length < 1 || v.items.length > 100) throw Error('INVALID_PAYOUT_REQUEST');
  const items = v.items.map((x: unknown): PayoutItem => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('INVALID_PAYOUT_REQUEST');
    const a = x as Record<string, unknown>;
    if (Object.keys(a).length !== 4 || Object.keys(a).some(k => !['passport_id','commission_id','expected_amount','expected_staff_name'].includes(k)) ||
      typeof a.passport_id !== 'string' || !id.test(a.passport_id) ||
      !(a.commission_id === null || (typeof a.commission_id === 'string' && id.test(a.commission_id))) ||
      typeof a.expected_amount !== 'string' || !/^\d{1,14}(?:\.\d{1,2})?$/.test(a.expected_amount) || Number(a.expected_amount) <= 0 ||
      typeof a.expected_staff_name !== 'string' || !a.expected_staff_name.trim() || a.expected_staff_name.length > 200 ||
      /[\u0000-\u001f]/.test(a.expected_staff_name)) throw Error('INVALID_PAYOUT_REQUEST');
    return a as PayoutItem;
  }).sort((a,b) => BigInt(a.passport_id) < BigInt(b.passport_id) ? -1 : 1);
  if (new Set(items.map(x => x.passport_id)).size !== items.length) throw Error('INVALID_PAYOUT_REQUEST');
  return {requestId:v.requestId, mode:v.mode as PayoutRequest['mode'], country:v.country, items};
}

/** Version 1 uses only the committed receipt, so retries keep the same recipient and body. */
export function payoutNotification(receipt: PayoutReceipt, group: PayoutReceipt['groups'][number]) {
  const details = group.items.slice(0,6).map((item,index) =>
    `${index+1}. ${item.passportName} (${item.passportNo}) — ${Number(item.amount).toFixed(2)} ৳`).join('\n');
  return {text:`কমিশন পরিশোধের রেকর্ড সংরক্ষিত\n\nপ্রিয় ${group.displayName || group.staffName},\nআপনার ${group.items.length}টি পাসপোর্টের কমিশন পরিশোধের রেকর্ড সংরক্ষণ করা হয়েছে।\nমোট: ${Number(group.amount).toFixed(2)} ৳\nদেশ: ${receipt.country}\n\n${details}${group.items.length>6 ? `\nএবং আরও ${group.items.length-6}টি।` : ''}\n\nAL ISLAH INTERNATIONAL (RL-1628)`};
}
