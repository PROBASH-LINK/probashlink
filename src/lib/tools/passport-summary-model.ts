import {companies} from '../companies/catalog';
import { normalizePassportNumber, type PassportLookup } from './passport';

export type WafidVerificationInput = {
  passportNumber: string;
  nationality: string;
  result: '' | 'FIT' | 'UNFIT' | 'PENDING';
  reference: string;
  medicalCenter: string;
  examinedOn: string;
  expiresOn: string;
  confirmed: boolean;
};
export type WafidVerification = Omit<WafidVerificationInput, 'result' | 'confirmed'> & {
  result: 'FIT' | 'UNFIT' | 'PENDING';
  method: 'user_checked_wafid';
  sourceUrl: 'https://wafid.com/en/medical-status-search/';
  checkedAt: string;
  independentVerification: false;
};

function text(value: unknown, max: number, required = false): string {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f]/.test(value) || (required && !value.trim())) throw Error('INVALID_VERIFICATION_DETAILS');
  return value.trim();
}
function date(value: unknown): string {
  if (value === '') return '';
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw Error('INVALID_VERIFICATION_DATE');
  return value;
}

/** Human evidence, not an API verification. Never infer a verdict from internal workflow flags. */
export function validateWafidVerification(lookup: PassportLookup, input: WafidVerificationInput, now = new Date()): WafidVerification {
  if (!input || typeof input !== 'object' || input.confirmed !== true) throw Error('WAFID_CHECK_REQUIRED');
  let passportNumber: string;
  try { passportNumber = normalizePassportNumber(input.passportNumber); } catch { throw Error('PASSPORT_CONFIRMATION_MISMATCH'); }
  if (passportNumber !== lookup.passport.passportNumber) throw Error('PASSPORT_CONFIRMATION_MISMATCH');
  const nationality = text(input.nationality, 60, true);
  if (!['FIT', 'UNFIT', 'PENDING'].includes(input.result)) throw Error('WAFID_RESULT_REQUIRED');
  const examinedOn = date(input.examinedOn), expiresOn = date(input.expiresOn);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  if ((examinedOn && examinedOn > today) || (examinedOn && expiresOn && expiresOn < examinedOn)) throw Error('INVALID_VERIFICATION_DATE');
  return { passportNumber, nationality, result: input.result as WafidVerification['result'], reference: text(input.reference, 100), medicalCenter: text(input.medicalCenter, 180), examinedOn, expiresOn, method: 'user_checked_wafid', sourceUrl: 'https://wafid.com/en/medical-status-search/', checkedAt: now.toISOString(), independentVerification: false };
}

/** Values are plain text. The renderer uses textContent, never user-controlled HTML or URLs. */
export function passportSummarySections(lookup: PassportLookup, verification: WafidVerification) {
  const passport = lookup.passport;
  const value = (input: string | null) => input?.trim() || 'Not recorded';
  return [
    { title: 'Applicant details', source: `Source: ${companies[lookup.company??'alislah'].name} workspace`, rows: [
      ['Full name', passport.name], ['Passport number', passport.passportNumber], ['Age', value(passport.age)],
      ['Job / trade', value(passport.trade)], ['Destination', value(passport.destination)],
    ] },
    { title: 'Medical result', source: 'Source: Wafid result checked and entered by a workspace user', rows: [
      ['Nationality', verification.nationality], ['Observed result', verification.result],
      ['Result / slip reference', value(verification.reference)], ['Medical center', value(verification.medicalCenter)],
      ['Examination date', value(verification.examinedOn)], ['Report expiry date', value(verification.expiresOn)],
    ] },
    { title: 'Office workflow', source: 'Source: internal records; separate from the Wafid result', rows: [
      ['Recorded medical status', value(passport.medical.status)], ['Recorded medical examination date', value(passport.medical.issueDate)],
      ['Fit Card workflow', value(passport.medical.fitCardStatus)],
    ] },
  ];
}
