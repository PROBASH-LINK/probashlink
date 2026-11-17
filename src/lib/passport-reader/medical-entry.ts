import {AccessError} from '@/lib/security/access';
import {passportReaderFailure} from './server';

export type MedicalEntryMode = 'new' | 'already_completed';
export type MedicalEntryQuota = {
  company: 'alislah'; scope: 'company'; timezone: 'Asia/Dhaka'; month: string;
  limit: 10; used: number; remaining: number; canRegister: boolean;
};
export type MedicalEntryStatus = {
  company: 'alislah'; passportId: number; medicalMode: MedicalEntryMode | null;
  registeredMonth?: string;
};

export function medicalEntryMode(value: unknown, company: string): MedicalEntryMode {
  if (value === undefined || value === 'new') return 'new';
  if (value === 'already_completed' && company === 'alislah') return value;
  throw new AccessError(400, 'INVALID_MEDICAL_ENTRY_MODE');
}

export function medicalEntryFailure(error: {code?: string; message?: string}): never {
  if (error.message === 'MEDICAL_EXEMPTION_MONTHLY_LIMIT' || error.message === 'MEDICAL_ALREADY_COMPLETED') {
    throw new AccessError(409, error.message);
  }
  if (error.message === 'INVALID_MEDICAL_ENTRY_MODE') throw new AccessError(400, error.message);
  if (error.message === 'MEDICAL_ENTRY_UNAVAILABLE') throw new AccessError(503, error.message);
  if (error.message === 'PASSPORT_NOT_FOUND' && error.code === 'PT404') throw new AccessError(404, 'PASSPORT_NOT_FOUND');
  return passportReaderFailure(error);
}

const month = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export function checkedMedicalEntryState(value: unknown, passportId?: number): MedicalEntryQuota | MedicalEntryStatus {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AccessError(503, 'MEDICAL_ENTRY_UNAVAILABLE');
  const v = value as Record<string, unknown>;
  if (v.company !== 'alislah') throw new AccessError(503, 'MEDICAL_ENTRY_UNAVAILABLE');
  if (passportId !== undefined) {
    if (v.passportId !== passportId || ![null, 'new', 'already_completed'].includes(v.medicalMode as null | string) ||
      (v.registeredMonth !== undefined && !month(v.registeredMonth)) ||
      (v.medicalMode === 'already_completed' && !month(v.registeredMonth))) throw new AccessError(503, 'MEDICAL_ENTRY_UNAVAILABLE');
    return {company: 'alislah', passportId, medicalMode: v.medicalMode as MedicalEntryMode | null,
      ...(typeof v.registeredMonth === 'string' ? {registeredMonth: v.registeredMonth} : {})};
  }
  if (v.scope !== 'company' || v.timezone !== 'Asia/Dhaka' || !month(v.month) || v.limit !== 10 ||
      !Number.isSafeInteger(v.used) || Number(v.used) < 0 || Number(v.used) > 10 ||
      v.remaining !== 10 - Number(v.used) || v.canRegister !== (Number(v.used) < 10)) throw new AccessError(503, 'MEDICAL_ENTRY_UNAVAILABLE');
  return {company: 'alislah', scope: 'company', timezone: 'Asia/Dhaka', month: v.month,
    limit: 10, used: Number(v.used), remaining: Number(v.remaining), canRegister: v.canRegister as boolean};
}
