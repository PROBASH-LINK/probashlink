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

const amounts = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });
export const money = (minor: number) => amounts.format(minor / 100) + ' টাকা';
export const serviceNames = { center_visit: 'ডায়াগনস্টিক সেন্টারে সেবা', home_request: 'বাসায় সেবার অনুরোধ' };
export const supportNames: Record<SupportCategory, string> = {
  general: 'সাধারণ প্রশ্ন', information: 'তথ্য সংশোধন বা প্রয়োজনীয় তথ্য', payment: 'পেমেন্টের সমস্যা',
  delay: 'সেবা পেতে দেরি', partner: 'পার্টনার নিয়ে অভিযোগ',
};

export function readView(): View {
  const value = new URLSearchParams(window.location.search).get('view');
  return value === 'apply' || value === 'orders' || value === 'support' ? value : 'home';
}
