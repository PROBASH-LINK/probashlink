export const blankOrganisation = {
  name: '', type: '', licence: '', person: '', phone: '', email: '', address: '',
};
export type Organisation = typeof blankOrganisation;
export type OrganisationField = keyof Organisation;
type CatalogIds = { countries: readonly string[]; works: readonly string[] };
export type PartnerApplication = {
  details: Organisation;
  countries: string[];
  works: string[];
  notes: string;
  consent: true;
};
export const applicationStatuses = ['review-pending', 'needs-information', 'approved', 'rejected'] as const;
export type ApplicationStatus = typeof applicationStatuses[number];
export type ApplicationDecision = 'approved' | 'rejected';
export type ApplicationInformationField = 'name' | 'person' | 'address' | 'licence';
export const isApplicationReference = (value: unknown): value is string =>
  typeof value === 'string' && /^PL-AG-[A-F0-9]{16}$/.test(value);

export type PartnerReceipt = {
  reference: string;
  receivedAt: string;
  status: ApplicationStatus;
  reviewedAt?: string;
  informationRequired?: ApplicationInformationField[];
  mode: 'local-demo';
};

export type ApplicationReviewRow = PartnerReceipt & {
  application: PartnerApplication;
  evidence: string | null;
  notificationDraft: { key: string; kind: 'review-required' | 'information-required'; audience: 'original-master' } | null;
};

export function parseApplicationReviewCursor(value: string) {
  const [receivedAt, reference, extra] = value.split('~');
  if (extra !== undefined || !isApplicationReference(reference) ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(receivedAt) ||
      !Number.isFinite(Date.parse(receivedAt)) || new Date(receivedAt).toISOString() !== receivedAt) return null;
  return { receivedAt, reference };
}

const limits: Record<OrganisationField, number> = {
  name: 160, type: 20, licence: 160, person: 160, phone: 28, email: 160, address: 400,
};
const organisationFields = Object.keys(limits) as OrganisationField[];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const cleanText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length <= limit && !Array.from(value).some(character => {
    const point = character.codePointAt(0)!;
    return (point < 32 && ![9, 10, 13].includes(point)) || point === 127;
  });

export function organisationIssue(details: Organisation, consent: boolean): string | undefined {
  for (const key of organisationFields) {
    if (!cleanText(details[key], limits[key]) || (key !== 'licence' && !details[key].trim())) return key;
  }
  if (!['recruiting', 'travel'].includes(details.type)) return 'type';
  const digits = details.phone.replace(/[০-৯]/g, n => String('০১২৩৪৫৬৭৮৯'.indexOf(n))).replace(/[ ()-]/g, '');
  if (!/^\+?\d{7,15}$/.test(digits)) return 'phone';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) return 'email';
  if (!consent) return 'consent';
}

function allowedSelections(values: unknown, allowed: readonly string[]): values is string[] {
  return Array.isArray(values) && values.length > 0 && values.length <= allowed.length &&
    values.every(value => typeof value === 'string' && allowed.includes(value)) && new Set(values).size === values.length;
}

export function parsePartnerApplication(raw: unknown, ids: CatalogIds): { application: PartnerApplication } | { field: string } {
  if (!isRecord(raw) || !isRecord(raw.details) || Object.keys(raw).some(key =>
    !['details', 'consent', 'countries', 'works', 'notes'].includes(key))) return { field: 'application' };
  const details = { ...blankOrganisation };
  if (Object.keys(raw.details).some(key => !Object.hasOwn(limits, key))) return { field: 'details' };
  for (const key of organisationFields) {
    const value = raw.details[key];
    if (!cleanText(value, limits[key])) return { field: key };
    details[key] = value.trim();
  }
  const problem = organisationIssue(details, raw.consent === true);
  if (problem) return { field: problem };
  if (!allowedSelections(raw.countries, ids.countries)) return { field: 'countries' };
  if (!allowedSelections(raw.works, ids.works)) return { field: 'works' };
  if (!cleanText(raw.notes, 700)) return { field: 'notes' };
  return { application: { details, countries: [...raw.countries].sort(), works: [...raw.works].sort(), notes: raw.notes.trim(), consent: true } };
}
