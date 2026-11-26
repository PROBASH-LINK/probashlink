// Owner decision (26 Nov 2026): these are the only destination countries shown on the
// PROBASH LINK website and dashboards, in this priority order. Other destinations are
// hidden from what people see or choose; stored records and finance data are untouched.
// Bangladesh is the home country, not a destination, and is never filtered by this list.

export type ApprovedDestination = {
  id: string;
  en: string;
  bn: string;
  /** Other spellings already used in records (case-insensitive). */
  aliases: readonly string[];
};

export const APPROVED_DESTINATIONS: readonly ApprovedDestination[] = [
  { id: 'saudi-arabia', en: 'Saudi Arabia', bn: 'সৌদি আরব', aliases: ['ksa', 'kingdom of saudi arabia', 'saudi'] },
  { id: 'singapore', en: 'Singapore', bn: 'সিঙ্গাপুর', aliases: [] },
  { id: 'maldives', en: 'Maldives', bn: 'মালদ্বীপ', aliases: [] },
  { id: 'kuwait', en: 'Kuwait', bn: 'কুয়েত', aliases: [] },
  { id: 'qatar', en: 'Qatar', bn: 'কাতার', aliases: [] },
  { id: 'italy', en: 'Italy', bn: 'ইতালি', aliases: [] },
  { id: 'portugal', en: 'Portugal', bn: 'পর্তুগাল', aliases: [] },
  { id: 'brunei', en: 'Brunei', bn: 'ব্রুনাই', aliases: ['brunei darussalam'] },
  { id: 'cyprus', en: 'Cyprus', bn: 'সাইপ্রাস', aliases: ['greek cyprus', 'republic of cyprus'] },
];

const normalize = (value: string) => value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
const known = new Map<string, ApprovedDestination>();
for (const destination of APPROVED_DESTINATIONS) {
  for (const name of [destination.id, destination.en, destination.bn, ...destination.aliases]) known.set(normalize(name), destination);
}

/** The approved destination a stored name, id or alias refers to, if any. */
export function findApprovedDestination(value: unknown): ApprovedDestination | undefined {
  return typeof value === 'string' && value.trim() ? known.get(normalize(value)) : undefined;
}

/** Whether a destination name, id or alias may be shown in lists and choices. */
export function isApprovedDestination(value: unknown): boolean {
  return findApprovedDestination(value) !== undefined;
}
