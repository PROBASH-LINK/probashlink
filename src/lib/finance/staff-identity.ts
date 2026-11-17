import {fromMinorUnits, toMinorUnits} from './money';

/** The caller must obtain this directory from one verified company scope. */
export type StaffIdentity = {
  id: string;
  name: string;
  username: string;
  /** Authoritative aliases only: do not add display names to a trusted directory. */
  aliases: string[];
  writeAlias: string | null;
  company?: string;
};

export type StaffTransaction = {
  id?: unknown;
  staff_id?: unknown;
  staff_name?: unknown;
  amount?: unknown;
  type?: unknown;
  country?: unknown;
  company?: unknown;
  [key: string]: unknown;
};

export type IdentityReviewReason = 'blank_identity' | 'unknown_alias' | 'ambiguous_alias' | 'invalid_staff_id' | 'unknown_staff_id' | 'unbound_staff_id';
export type StaffResolution =
  | {status: 'resolved'; staff: StaffIdentity; staffId: string; source: 'staff_id' | 'alias'}
  | {status: 'review'; reason: IdentityReviewReason};

export function normalizeStaffAlias(value: unknown): string {
  // Match the database's lower(btrim(text)): only ASCII spaces are stripped.
  // ECMAScript trim would also strip tabs/newlines and could merge identities
  // which the authoritative alias registry deliberately keeps distinct.
  return typeof value === 'string' ? value.replace(/^ +| +$/g, '').toLowerCase() : '';
}

function identityId(value: unknown): string | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  if (typeof value !== 'string' || !value || value !== value.trim() || /[\s\u0000-\u001f\u007f]/u.test(value)) return null;
  return value;
}

function indexDirectory(staff: readonly StaffIdentity[], company?: string) {
  const byId = new Map<string, StaffIdentity>();
  const byAlias = new Map<string, Set<string>>();
  for (const identity of staff) {
    const id = identityId(identity.id);
    if (!id || typeof identity.id !== 'string' || !Array.isArray(identity.aliases)) throw new Error('INVALID_STAFF_DIRECTORY');
    if (company && identity.company !== undefined && identity.company !== company) throw new Error('STAFF_DIRECTORY_COMPANY_MISMATCH');
    if (byId.has(id)) throw new Error('DUPLICATE_STAFF_ID');
    byId.set(id, identity);
    for (const rawAlias of identity.aliases) {
      const alias = normalizeStaffAlias(rawAlias);
      if (!alias) continue;
      const ids = byAlias.get(alias) ?? new Set<string>();
      ids.add(id);
      byAlias.set(alias, ids);
    }
  }
  return {byId, byAlias};
}

function resolve(index: ReturnType<typeof indexDirectory>, row: Pick<StaffTransaction, 'staff_id' | 'staff_name'>): StaffResolution {
  // A present null is an explicit durable "unbound" result from the database,
  // not a request to infer ownership from a name on a subsequent read.
  if (row.staff_id === null) return {status: 'review', reason: 'unbound_staff_id'};
  // An explicit identifier is binding, including when its staff member is absent.
  // Never reassign an orphan ID by matching a mutable name.
  if (row.staff_id !== undefined) {
    const id = identityId(row.staff_id);
    if (!id) return {status: 'review', reason: 'invalid_staff_id'};
    const staff = index.byId.get(id);
    return staff ? {status: 'resolved', staff, staffId: id, source: 'staff_id'} : {status: 'review', reason: 'unknown_staff_id'};
  }
  const alias = normalizeStaffAlias(row.staff_name);
  if (!alias) return {status: 'review', reason: 'blank_identity'};
  const ids = index.byAlias.get(alias);
  if (!ids?.size) return {status: 'review', reason: 'unknown_alias'};
  if (ids.size !== 1) return {status: 'review', reason: 'ambiguous_alias'};
  const id = ids.values().next().value as string;
  return {status: 'resolved', staff: index.byId.get(id)!, staffId: id, source: 'alias'};
}

/** Pass the already-scoped directory; this helper does not establish authorization. */
export function resolveStaffIdentity(staff: readonly StaffIdentity[], row: Pick<StaffTransaction, 'staff_id' | 'staff_name'>): StaffResolution {
  return resolve(indexDirectory(staff), row);
}

type MinorTotals = {totalAdvance: bigint; totalAdjusted: bigint; commission: bigint; otherAmount: bigint; rowCount: number};
function emptyTotals(): MinorTotals {
  return {totalAdvance: 0n, totalAdjusted: 0n, commission: 0n, otherAmount: 0n, rowCount: 0};
}
function addAmount(totals: MinorTotals, type: string, amount: bigint) {
  if (type === 'ADVANCE') totals.totalAdvance += amount;
  else if (type === 'ADJUSTMENT') totals.totalAdjusted += amount;
  else if (type === 'COMMISSION') totals.commission += amount;
  else totals.otherAmount += amount;
  totals.rowCount++;
}
function safeDisplay(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('STAFF_TOTAL_OUT_OF_RANGE');
  return Number(value) / 100;
}
function publicTotals(totals: MinorTotals) {
  const advances = totals.totalAdvance - totals.totalAdjusted;
  return {
    totalAdvance: safeDisplay(totals.totalAdvance),
    totalAdjusted: safeDisplay(totals.totalAdjusted),
    advances: safeDisplay(advances),
    commission: safeDisplay(totals.commission),
    otherAmount: safeDisplay(totals.otherAmount),
    rowCount: totals.rowCount,
    exact: {
      totalAdvance: fromMinorUnits(totals.totalAdvance),
      totalAdjusted: fromMinorUnits(totals.totalAdjusted),
      advances: fromMinorUnits(advances),
      commission: fromMinorUnits(totals.commission),
      otherAmount: fromMinorUnits(totals.otherAmount),
    },
  };
}

export type AdvanceTotals = ReturnType<typeof publicTotals>;
export type StaffAdvanceSummary = StaffIdentity & AdvanceTotals & {staffId: string; company: string};
export type ResolvedStaffTransaction = {row: StaffTransaction; staff: StaffIdentity; staffId: string; source: 'staff_id' | 'alias'; amount: string; type: string};
export type UnresolvedStaffTransaction = {row: StaffTransaction; reason: IdentityReviewReason | 'unknown_transaction_type'; amount: string; type: string};
export type ExcludedStaffTransaction = {row: StaffTransaction; reason: 'country_mismatch' | 'company_mismatch'};

/**
 * Each in-scope transaction contributes once to either covered or review totals.
 * Malformed amounts or duplicate IDs abort the calculation instead of producing a
 * plausible partial balance. Currency stays in minor units until presentation.
 */
export function buildAdvanceSummary(
  staff: readonly StaffIdentity[],
  transactions: readonly StaffTransaction[],
  country: string,
  company: string,
) {
  if (!country?.trim() || !company?.trim() || company !== company.trim()) throw new Error('STAFF_SCOPE_REQUIRED');
  const directory = indexDirectory(staff, company);
  const byStaff = new Map(staff.map(identity => [identity.id, emptyTotals()]));
  const covered = emptyTotals(), review = emptyTotals();
  const resolvedRows: ResolvedStaffTransaction[] = [], unresolvedRows: UnresolvedStaffTransaction[] = [], excludedRows: ExcludedStaffTransaction[] = [];
  const seenTransactions = new Set<string>();

  for (const row of transactions) {
    if (row.company !== undefined && row.company !== company) {
      excludedRows.push({row, reason: 'company_mismatch'});
      continue;
    }
    if (row.country !== country) {
      excludedRows.push({row, reason: 'country_mismatch'});
      continue;
    }
    const transactionId = identityId(row.id);
    if (!transactionId) throw new Error('INVALID_STAFF_TRANSACTION_ID');
    if (seenTransactions.has(transactionId)) throw new Error('DUPLICATE_STAFF_TRANSACTION_ID');
    seenTransactions.add(transactionId);

    let minor: bigint;
    try {
      if (typeof row.amount !== 'number' && typeof row.amount !== 'string') throw new Error('INVALID_AMOUNT');
      if (typeof row.amount === 'number' && (!Number.isFinite(row.amount) || row.amount < 0)) throw new Error('INVALID_AMOUNT');
      minor = toMinorUnits(String(row.amount));
      safeDisplay(minor);
    } catch {
      throw new Error(`INVALID_STAFF_TRANSACTION_AMOUNT:${transactionId}`);
    }
    const amount = fromMinorUnits(minor);
    const type = typeof row.type === 'string' ? row.type.trim().toUpperCase() : '';
    if (!['ADVANCE', 'ADJUSTMENT', 'COMMISSION'].includes(type)) {
      unresolvedRows.push({row, reason: 'unknown_transaction_type', amount, type});
      addAmount(review, type, minor);
      continue;
    }
    const resolution = resolve(directory, row);
    if (resolution.status === 'review') {
      unresolvedRows.push({row, reason: resolution.reason, amount, type});
      addAmount(review, type, minor);
      continue;
    }
    resolvedRows.push({row, staff: resolution.staff, staffId: resolution.staffId, source: resolution.source, amount, type});
    addAmount(byStaff.get(resolution.staffId)!, type, minor);
    addAmount(covered, type, minor);
  }
  const summaries: StaffAdvanceSummary[] = staff.map(identity => ({...identity, staffId: identity.id, company, ...publicTotals(byStaff.get(identity.id)!)}));
  return {company, country, summaries, resolvedRows, unresolvedRows, excludedRows, coveredTotals: publicTotals(covered), reviewTotals: publicTotals(review), hasReview: unresolvedRows.length > 0};
}
