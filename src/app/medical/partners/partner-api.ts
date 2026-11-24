import type { PartnerProfile, PartnerInstitutionFixture, Capability, PartnerTaskView } from '@/lib/medical/partner-registry';

export type View = 'apply' | 'dashboard' | 'manager';
export type Session = { active: boolean; role: 'partner' | 'manager' | null; expiresAt: string | null };
export type ProfileResponse = { profile: PartnerProfile | null; fixture: PartnerInstitutionFixture; tasks: PartnerTaskView[] };
export const capabilityNames: Record<Capability, string> = {
  document_collection: 'নথি সংগ্রহ', center_visit: 'ডায়াগনস্টিক সেন্টারে সমন্বয়', appointment_assistance: 'অ্যাপয়েন্টমেন্টে সহায়তা',
  home_service: 'অনুমোদিত বাসায় সেবা', sample_collection: 'অনুমোদিত নমুনা সংগ্রহ', other_verified: 'সেন্টারে প্রবেশগম্যতা সহায়তা',
};
export const stateNames: Record<PartnerProfile['state'], string> = {
  draft: 'খসড়া', submitted: 'আবেদন জমা হয়েছে', under_review: 'যাচাই চলছে', information_required: 'আরও তথ্য প্রয়োজন',
  verified: 'যাচাইকৃত', active: 'অনুমোদিত ও সক্রিয়', unavailable: 'সাময়িক অনুপলব্ধ', suspended: 'সাময়িক স্থগিত', rejected: 'প্রত্যাখ্যাত', expired: 'মেয়াদ শেষ',
};
export class PartnerApiError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
export async function request<T>(query: string | object, resource: 'partner' | 'assignment' | 'documents' = 'partner'): Promise<T> {
  const get = typeof query === 'string';
  const response = await fetch('/api/medical/' + resource + (get ? '?view=' + query : ''), {
    method: get ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
    ...(get ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new PartnerApiError(response.status, typeof result?.error === 'string' ? result.error : '');
  return result as T;
}
export function errorText(error: unknown) {
  if (!(error instanceof PartnerApiError)) return 'সংযোগ পাওয়া যায়নি। সংযোগ ফিরলে একই তথ্য দিয়ে আবার চেষ্টা করুন।';
  if (error.status === 401) return 'সেশনের মেয়াদ শেষ হয়েছে অথবা প্রবেশের তথ্য মেলেনি। নতুন করে প্রবেশ করুন।';
  if (error.status === 403) return 'এই কাজের জন্য বর্তমান সেশনের অনুমতি নেই।';
  if (error.status === 429) return 'পরপর কয়েকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।';
  if (error.status === 409) return 'এই আবেদন বা কাজের বর্তমান অবস্থা বদলেছে। সর্বশেষ তথ্য দেখে আবার চেষ্টা করুন।';
  if (error.status === 400 || error.status === 422) return 'নমুনা তথ্য, সেবার অনুমতি ও প্রয়োজনীয় প্রমাণ আবার মিলিয়ে নিন।';
  return 'অনুরোধটি শেষ করা যায়নি। আবার চেষ্টা করুন।';
}
export const bnNumber = (value: number) => new Intl.NumberFormat('bn-BD').format(value);
