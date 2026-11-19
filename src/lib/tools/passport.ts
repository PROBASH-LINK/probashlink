import type {CompanyId} from '@/lib/companies/catalog';

/** Public shape for an authenticated internal-record lookup, never a medical certificate. */
export type PassportLookup = {
  company?: CompanyId;
  passport: {
    id: number;
    name: string;
    passportNumber: string;
    age: string | null;
    trade: string | null;
    destination: string | null;
    medical: {
      status: string | null;
      issueDate: string | null;
      progress: string | null;
      workflowComplete: boolean | null;
      fitCardStatus: string | null;
      source: 'internal_record';
      externallyVerified: false;
    };
  };
  checkedAt: string;
  source: { label: string; href: string };
  notice: string;
};

export class PassportInputError extends Error {}

export function normalizePassportNumber(value: unknown): string {
  if (typeof value !== 'string' || value.length > 24) throw new PassportInputError('INVALID_PASSPORT_NUMBER');
  const passportNumber = value.trim().toUpperCase();
  // No wildcard, filter grammar, internal spacing, Unicode lookalikes or name search.
  if (!/^[A-Z0-9]{5,20}$/.test(passportNumber)) throw new PassportInputError('INVALID_PASSPORT_NUMBER');
  return passportNumber;
}

export function passportLookupInput(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 ||
      !Object.hasOwn(value, 'passportNumber')) throw new PassportInputError('INVALID_PASSPORT_NUMBER');
  return normalizePassportNumber((value as Record<string, unknown>).passportNumber);
}

export const passportLookupNotice = 'এগুলো অফিসে নথিভুক্ত অভ্যন্তরীণ তথ্য। Medical status ও examination date চিকিৎসাকেন্দ্র বা Wafid থেকে এখানে যাচাই করা হয়নি। Fit Card-এর UPDATED অবস্থাটি কাজের অগ্রগতি; এটি মেডিকেল ফল বা সনদ নয়।';

export function passportLookupEndpoint(company: CompanyId) {
  return company === 'alislah' ? '/api/tools/passport' : `/api/companies/${company}/fit-card`;
}
