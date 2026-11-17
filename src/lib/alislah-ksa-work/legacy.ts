import type {KsaRepresentative} from './client';

export type LegacyCharge = {
  passportId: number;
  representative: string;
  received: boolean;
  working: boolean;
  completed: boolean;
  left: boolean;
  workCost: number;
  kafalaCost: number;
  totalBill: number;
  legacyKafalaUnbilled: boolean;
  legacy: boolean;
  managedTicket: boolean;
};
export type LegacyBalances = {
  company: 'alislah'; country: 'Saudi Arabia';
  representatives: KsaRepresentative[];
  passengers: LegacyCharge[];
};
export function legacyWorkStatus(line: Pick<LegacyCharge,'left'|'completed'|'working'|'received'>) {
  if (line.left) return 'Left independently';
  if (line.completed) return 'Kafela Done';
  if (line.working) return 'In Work';
  return line.received ? 'In Room' : 'Awaiting receipt';
}
export function checkedLegacyBalances(result: unknown): LegacyBalances {
  const value = result as LegacyBalances;
  if (!value || value.company !== 'alislah' || value.country !== 'Saudi Arabia' ||
      !Array.isArray(value.representatives) || !Array.isArray(value.passengers) ||
      !value.representatives.every(r => typeof r.name === 'string' &&
        [r.total,r.workRate,r.kafalaRate,r.bill,r.paid,r.due].every(Number.isFinite)) ||
      !value.passengers.every(p => Number.isSafeInteger(p.passportId) &&
        typeof p.representative === 'string' && [p.workCost,p.kafalaCost,p.totalBill].every(Number.isFinite) &&
        [p.received,p.working,p.completed,p.left,p.managedTicket].every(v => typeof v === 'boolean'))) {
    throw Error('Cannot verify the Saudi work ledger. Refresh before recording a payment.');
  }
  return value;
}
export function ksaLegacyGuidance(message?: string) {
  if (!message) return null;
  if (/ASSIGN_FROM_FLIGHT|USE_MASTER_FLIGHT/.test(message)) return 'Master Workflow → Flight / Ticket থেকে প্রতিনিধি অ্যাসাইন করুন।';
  if (/USE_MASTER_KSA_WORK|USE_MASTER_LEDGER|MANAGED_FLIGHT/.test(message)) return 'এই যাত্রীর তথ্য Master → KSA Expenses → Work Expense থেকে পরিবর্তন করুন।';
  if (/KSA_POSTED_BILL_REVIEW|KSA_LEGACY_LOCKED|KSA_REASSIGN_LOCKED/.test(message)) return 'এই যাত্রীর বিল ইতিমধ্যে হয়েছে। পরিবর্তনের জন্য মাস্টার খাতাটি যাচাই করুন।';
  if (/DUE|OVERPAY|ADVANCE|BALANCE_CHANGED/.test(message)) return 'পেমেন্টটি বর্তমান বকেয়ার চেয়ে বেশি। হিসাব রিফ্রেশ করে অঙ্ক মিলিয়ে নিন।';
  if (/LOCKED|INVALID_TRANSITION|KAFALA.*CONFIRM/.test(message)) return 'এই ধাপটি পরিবর্তনের আগে যাত্রীর সর্বশেষ অবস্থা দেখুন।';
  return null;
}
