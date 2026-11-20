export const slaLabels = {
  unassigned: 'এজেন্সি বা Staff বরাদ্দ বাকি',
  waiting_acceptance: 'Staff-এর গ্রহণ বাকি',
  overdue_followup: 'ফলো-আপের সময় পেরিয়েছে',
  unanswered: 'গ্রাহকের উত্তর বাকি',
  failed_outgoing: 'পাঠানো ব্যর্থ',
  handover_pending: 'মানব সহায়তা অপেক্ষমাণ',
  no_eligible_staff: 'যোগ্য Staff নেই',
} as const;

export type SlaKind = keyof typeof slaLabels;

export function isSlaKind(value: unknown): value is SlaKind {
  return typeof value === 'string' && Object.hasOwn(slaLabels, value);
}

export function validMinutes(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647);
}

export function supportsStaffReminder(kind: SlaKind): boolean {
  return kind !== 'unassigned' && kind !== 'no_eligible_staff' && kind !== 'overdue_followup';
}
