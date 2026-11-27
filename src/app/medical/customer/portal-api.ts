import type {MedicalLanguage, MedicalText} from '@/lib/medical/ui-preferences';
import type {CustomerResultPreview} from '@/lib/medical/result-preview';
import type { getCustomerOffer, CustomerDraft, CustomerOrderView, SupportCategory } from '@/lib/medical/customer-order';

export type Offer = ReturnType<typeof getCustomerOffer>;
export type Location = { division: string; district: string; locality: string };
export type Contact = { name: string; mobile: string };
export type Session = { active: boolean; expiresAt: string | null };
export type SupportView = { id: string; orderId: string | null; category: SupportCategory; status: 'open'; createdAt: string };
export type View = 'home' | 'apply' | 'orders' | 'support';

type Payload = { session: Session; draft: CustomerDraft | null; orders: CustomerOrderView[]; order: CustomerOrderView; support: SupportView; result: CustomerResultPreview };
export class PortalError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

export async function customerRequest<K extends keyof Payload>(field: K, body?: object, query?: Record<string, string>): Promise<Payload[K]> {
  const response = await fetch('/api/medical/customer' + (body ? '' : '?' + new URLSearchParams({...query, view: field})), {
    method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new PortalError(response.status, typeof payload?.error === 'string' ? payload.error : '');
  }
  const data = await response.json();
  if (!(field in data)) throw new PortalError(503, 'INVALID_RESPONSE');
  return data[field];
}

const amounts = {
  bn: new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }),
};
export const money = (minor: number, lang: MedicalLanguage) => amounts[lang].format(minor / 100) + (lang === 'bn' ? ' টাকা' : ' BDT');
export const tierNames: Record<'normal' | 'premium', readonly [string, string]> = { normal: ['Normal service', 'নরমাল সেবা'], premium: ['Premium service', 'প্রিমিয়াম সেবা'] };
export const tierDetails: Record<'normal' | 'premium', readonly [string, string]> = {
  normal: ['Wafid slip, guidance and status reminders on WhatsApp.', 'Wafid স্লিপ, নির্দেশনা ও WhatsApp-এ স্ট্যাটাস রিমাইন্ডার।'],
  premium: ['Everything in normal, plus appointment scheduling, a travel plan, meet-and-assist at the Dhaka centre and priority replies.', 'নরমালের সবকিছু, সঙ্গে অ্যাপয়েন্টমেন্টের সময়সূচি, যাতায়াত পরিকল্পনা, ঢাকার সেন্টারে সঙ্গ ও অগ্রাধিকার সাড়া।'],
};
export const serviceNames: Record<'center_visit' | 'home_request', readonly [string, string]> = { center_visit: ['Service at a diagnostic center', 'ডায়াগনস্টিক সেন্টারে সেবা'], home_request: ['Home service request', 'বাসায় সেবার অনুরোধ'] };
export const supportNames: Record<SupportCategory, readonly [string, string]> = {
  general: ['General question', 'সাধারণ প্রশ্ন'], information: ['Correct or provide information', 'তথ্য সংশোধন বা প্রয়োজনীয় তথ্য'], payment: ['Payment problem', 'পেমেন্টের সমস্যা'],
  delay: ['Delay in getting service', 'সেবা পেতে দেরি'], partner: ['Complaint about a partner', 'পার্টনার নিয়ে অভিযোগ'],
};

/** Picks the viewer's language from an [English, Bengali] label pair. */
export const pick = (t: MedicalText, label: readonly [string, string]) => t(label[0], label[1]);

export function readView(): View {
  const value = new URLSearchParams(window.location.search).get('view');
  return value === 'apply' || value === 'orders' || value === 'support' ? value : 'home';
}
