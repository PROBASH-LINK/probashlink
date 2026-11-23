import { pathToFileURL } from 'node:url';

export type OnboardingItem = { reference: string; receivedAt: string; name: string; licence: string; complete: boolean };
export type OnboardingPage = { items: OnboardingItem[]; pending: number; more: boolean };
export type OnboardingDecision = 'approved' | 'rejected';
export const validApplication = (value: unknown): value is string => typeof value === 'string' && /^PL-AG-[0-9A-F]{16}$/.test(value);

export class OnboardingError extends Error {}
const assertReferenceValue = (value: unknown) => {
  if (typeof value !== 'string' || /[\p{Cf}\p{Cc}]/u.test(value)) return false;
  const core = value.normalize('NFKC').toLowerCase().replace(/[০-৯]/gu, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '');
  return /[\p{L}\p{N}]/u.test(core) && !/^0+$/.test(core) &&
    !['na','none','nil','pending','unknown','notapplicable','notavailable','notprovided','tbd','নেই','প্রযোজ্যনয়','দেওয়াহয়নি','অপেক্ষমাণ',
      'verified','approved','ok','yes','যাচাইকৃত','অনুমোদিত'].includes(core);
};
function details(payload: string) {
  const { details: item } = JSON.parse(payload);
  if (!item || typeof item !== 'object') throw new OnboardingError('INBOX_UNAVAILABLE');
  const complete = ['name','person','address'].every(field => typeof item[field] === 'string' && /[\p{L}\p{N}]/u.test(item[field]))
    && assertReferenceValue(item.licence);
  return { name: String(item.name || ''), licence: String(item.licence || ''), complete };
}

type SqlRow = Record<string, string | number | null>;
type LocalDatabase = {
  exec(sql: string): void; close(): void;
  prepare(sql: string): {
    get(...args: (string | number)[]): SqlRow | undefined;
    all(...args: (string | number)[]): SqlRow[];
    run(...args: (string | number)[]): unknown;
  };
};
function open(file: string, mode: 'ro' | 'rw') {
  const sqlite = process.getBuiltinModule('node:sqlite') as
    { DatabaseSync: new (path: string, options: { readOnly: boolean }) => LocalDatabase } | undefined;
  if (!sqlite) throw new OnboardingError('INBOX_UNAVAILABLE');
  const uri = pathToFileURL(file);
  uri.searchParams.set('mode', mode);
  return new sqlite.DatabaseSync(uri.href, { readOnly: mode === 'ro' });
}

export function readOnboarding(file: string, page: number): OnboardingPage {
  if (!Number.isInteger(page) || page < 0 || page > 9999) throw new OnboardingError('INVALID_PAGE');
  const db = open(file, 'ro');
  try {
    db.exec('begin');
    const reviews = db.prepare("select 1 from sqlite_master where type='table' and name='agency_application_reviews'").get();
    const from = "from agency_applications a where a.status='review-pending'" +
      (reviews ? ' and not exists(select 1 from agency_application_reviews r where r.reference=a.reference)' : '');
    const n = db.prepare('select count(*) as n ' + from).get();
    const rows = db.prepare('select a.reference,a.received_at,a.application_json ' + from +
      ' order by a.received_at desc,a.reference desc limit 21 offset ?').all(page * 20);
    return { items: rows.slice(0,20).map(row => ({ reference: String(row.reference), receivedAt: String(row.received_at),
      ...details(String(row.application_json)) })), pending: Number(n?.n), more: rows.length > 20 };
  } finally { db.close(); }
}

/** Append one final, attributable decision to the existing loopback-only application inbox. */
export function decideOnboarding(file: string, reference: string, decision: OnboardingDecision, evidence: string,
  reviewerId: string, organizationId: string) {
  if (!validApplication(reference) || !['approved','rejected'].includes(decision) || !evidence.trim() || evidence.length > 500)
    throw new OnboardingError('INVALID_REVIEW');
  const db = open(file, 'rw');
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2500; BEGIN IMMEDIATE');
    const application = db.prepare("select application_json from agency_applications where reference=? and status='review-pending'").get(reference);
    if (!application) throw new OnboardingError('APPLICATION_NOT_FOUND');
    // Same columns as the existing local intake review contract. A missing inbox is never created here.
    db.exec(`create table if not exists agency_application_reviews (
      reference text primary key references agency_applications(reference), status text not null check(status in ('approved','rejected')),
      evidence text not null check(length(trim(evidence)) between 1 and 500), reviewed_at text not null,
      reviewer_id text not null, organization_id text not null);
      create trigger if not exists s12_immutable_review_update before update on agency_application_reviews
        begin select raise(abort,'IMMUTABLE_REVIEW'); end;
      create trigger if not exists s12_immutable_review_delete before delete on agency_application_reviews
        begin select raise(abort,'IMMUTABLE_REVIEW'); end;`);
    const existing = db.prepare('select * from agency_application_reviews where reference=?').get(reference);
    if (existing && (existing.status !== decision || existing.evidence !== evidence || existing.reviewer_id !== reviewerId ||
      existing.organization_id !== organizationId)) throw new OnboardingError('REVIEW_CHANGED');
    if (!existing) {
      if (decision === 'approved' && (!details(String(application.application_json)).complete || !assertReferenceValue(evidence)))
        throw new OnboardingError('VERIFICATION_REQUIRED');
      db.prepare('insert into agency_application_reviews(reference,status,evidence,reviewed_at,reviewer_id,organization_id) values(?,?,?,?,?,?)')
        .run(reference, decision, evidence, new Date().toISOString(), reviewerId, organizationId);
    }
    db.exec('commit');
    return { reference, decision };
  } finally { db.close(); }
}
