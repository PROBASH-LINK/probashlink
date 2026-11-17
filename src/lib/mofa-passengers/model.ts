export const mofaFields = ['application', 'mofa', 'medical'] as const;
export type MofaField = typeof mofaFields[number];
export type MofaReference = {value: string; enteredAt: string | null; completedAt: string | null};
export const fingerNoticeStates = ['queued', 'template_pending', 'missing_recipient', 'accepted', 'delivered', 'read', 'uncertain', 'failed'] as const;
export type FingerNoticeState = typeof fingerNoticeStates[number];
export type FingerSchedule = {
  date: string; uploadedAt: string; documentUrl: string;
  notifications: {passenger: FingerNoticeState; staff: FingerNoticeState};
};
export type MofaPassenger = {
  /** Explicit manual enrollment; never implies a completed Takamol job. */
  manualMofa?: boolean; fingerOwnerId?: string; fingerStorageBucket?: 'mofa-finger-documents';
  workflowId: number; passportId: number; jobId: string | null; country: string;
  name: string; passportNo: string; staff: string | null;
  takamolCompleted: boolean; canEdit: boolean; revision: number; serverTime: string;
  canUploadFingerSchedule: boolean; fingerSchedule: FingerSchedule | null;
  identity: {
    firstName: string | null; lastName: string | null; passportNo: string;
    dateOfIssue: string | null; dateOfExpiry: string | null; placeOfBirth: string | null;
    dateOfBirth: string | null; occupation: string | null; email: 'alwafint@gmail.com';
  };
  photoUrl: string | null;
  fields: Record<MofaField, MofaReference>;
};
export function mofaDigits(value: unknown): string {
  if (typeof value !== 'string' || value.length > 32) throw Error('INVALID_MOFA_INPUT');
  const digits = value.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  if (!/^\d{0,32}$/.test(digits)) throw Error('INVALID_MOFA_INPUT');
  return digits;
}
