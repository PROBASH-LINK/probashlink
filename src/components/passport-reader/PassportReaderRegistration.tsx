'use client';
import {usePathname} from 'next/navigation';
import {useStoredLanguage} from './useStoredLanguage';
import {uploadPassportFile} from '@/lib/passport-reader/upload-client';
import PaymentPassengerPhoto from '@/components/medical-payments/PaymentPassengerPhoto';

import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {ArrowLeft, ArrowRight, BookOpen, BriefcaseBusiness, Check, ChevronDown, FileText, ImagePlus, LockKeyhole, ScanText, Trash2, Upload, X, Loader2, AlertCircle, Save, HeartPulse, Phone, ScanLine, Clock3, ReceiptText, RefreshCw, ClipboardList} from 'lucide-react';
import {companies, type CompanyId} from '@/lib/companies/catalog';
import {MEDICAL_PROOF_MAX_BYTES, MEDICAL_PROOF_MIMES, medicalFeeMinor, type MedicalPayment, type MedicalPaymentConfiguration} from '@/lib/medical-payments/model';
import s from './passport-reader-registration.module.css';
import {priceBook, type PriceBookService} from '@/lib/saudi-hub/price-book';

export const passportFieldKeys = ['passportNo', 'firstName', 'lastName', 'dob', 'pob', 'sex', 'nationality', 'doi', 'doe', 'personalNo', 'type', 'countryCode', 'father', 'emergencyPhone'] as const;
export type PassportField = typeof passportFieldKeys[number];
export type PassportReaderFields = Record<PassportField, string>;
type Language = 'bn' | 'en';
type Staff = {id?: number | string; name: string; username?: string};
type Category = {trade: string; type?: string; rate?: number | string};
export type RegistrationInput = {
  fields: PassportReaderFields;
  business: {mobile: string; category: string; rateType: string; date: string; medical_fee: string; staff: string; staffId?: string; country: string; amount: number};
};
export type RegisteredPassport = {company: CompanyId; id: number | string; unique_id: string; status: 'saved'; name?: string; amount?: number; staff?: string; medicalMode?: 'new' | 'already_completed'; medicalExemption?: {registeredMonth: string}};
export type PassportReaderRegistrationProps = {
  company: CompanyId;
  currentUser: {id?: string | number; name?: string; username?: string; role?: string};
  categoriesList?: Category[];
  staffList?: Staff[];
  selectedCountry?: string;
  onClose: () => void;
  onManualRegistration?: () => void;
  onSuccess: () => void;
  onRegistered?: (result: RegisteredPassport, input: RegistrationInput, options?: {medicalPayment?: true; medicalAlreadyCompleted?: true}) => Promise<void>;
};
const labels: Record<PassportField, [string, string]> = {
  passportNo: ['পাসপোর্ট নম্বর', 'Passport No'], firstName: ['প্রথম নাম', 'First Name'], lastName: ['শেষ / পারিবারিক নাম', 'Last / Family Name'],
  dob: ['জন্মতারিখ', 'Date of Birth'], pob: ['জন্মস্থান', 'Place of Birth'], sex: ['লিঙ্গ', 'Sex / Gender'], nationality: ['জাতীয়তা', 'Nationality'],
  doi: ['পাসপোর্ট ইস্যুর তারিখ', 'Date of Issue'], doe: ['পাসপোর্টের মেয়াদ', 'Date of Expiry'], personalNo: ['ব্যক্তিগত / এনআইডি নম্বর', 'Personal / NID No'],
  type: ['পাসপোর্টের ধরন', 'Passport Type'], countryCode: ['দেশের কোড / ইস্যুকারী দেশ', 'Country Code / Issuing Country'], father: ['পিতার নাম', "Father’s Name"], emergencyPhone: ['জরুরি যোগাযোগ নম্বর', 'Emergency Phone'],
};
const blankFields = (): PassportReaderFields => Object.fromEntries(passportFieldKeys.map(key => [key, ''])) as PassportReaderFields;
const dateKeys = new Set<PassportField>(['dob', 'doi', 'doe']);
const additionalKeys = passportFieldKeys.slice(9);
const maxBytes = 5 * 1024 * 1024;
const mimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
export function passportRegistrationLanguageKey(role?: string, pathname = '') {
  if (role === 'Staff') return 'probashlink-staff-language';
  if (role === 'HR') return 'probashlink-accounts-language';
  if (role === 'Operations') return 'probashlink-operations-language';
  return pathname.startsWith('/management/agencies/') ? 'probashlink-company-admin-language' : 'probashlink-master-language';
}
export function parseMedicalFee(value: string): string | null {
  const normalized = value.trim().replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > 100000000) return null;
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}
function paymentConfiguration(value: unknown): MedicalPaymentConfiguration {
  if (!value || typeof value !== 'object' || typeof (value as MedicalPaymentConfiguration).enabled !== 'boolean') throw Error('PAYMENT_CONFIGURATION_UNAVAILABLE');
  return value as MedicalPaymentConfiguration;
}
type MedicalEntryQuota = {company: 'alislah'; scope: 'company'; timezone: 'Asia/Dhaka'; month: string; limit: 10; used: number; remaining: number; canRegister: boolean};
function medicalEntryQuota(value: Record<string, unknown>): MedicalEntryQuota {
  if (value.company !== 'alislah' || value.scope !== 'company' || value.timezone !== 'Asia/Dhaka' ||
    typeof value.month !== 'string' || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(value.month) || value.limit !== 10 ||
    !Number.isSafeInteger(value.used) || Number(value.used) < 0 || Number(value.used) > 10 ||
    value.remaining !== 10 - Number(value.used) || value.canRegister !== (Number(value.remaining) > 0)) throw Error('MEDICAL_ENTRY_UNAVAILABLE');
  return value as MedicalEntryQuota;
}
async function savedMedicalMode(company: CompanyId, passportId: number | string, signal: AbortSignal) {
  if (company !== 'alislah') return null;
  const result = await paymentRequest(`/api/passport-reader/medical-entry?${new URLSearchParams({company, passportId: String(passportId)})}`, signal);
  if (result.company !== company || String(result.passportId) !== String(passportId) || ![null, 'new', 'already_completed'].includes(result.medicalMode as string | null)) throw Error('MEDICAL_ENTRY_UNAVAILABLE');
  return result.medicalMode as 'new' | 'already_completed' | null;
}
function confirmedPayment(value: unknown, company: CompanyId, passportId: number): MedicalPayment {
  const payment = value as MedicalPayment | null;
  if (!payment || typeof payment.id !== 'string' || payment.company !== company || Number(payment.passportId) !== passportId ||
    !Number.isSafeInteger(payment.amountMinor) || payment.amountMinor <= 0 || payment.currency !== 'BDT' ||
    !['awaiting_proof', 'pending', 'completed'].includes(payment.state) || typeof payment.candidateName !== 'string' || typeof payment.passportNo !== 'string') throw Error('PAYMENT_UNCONFIRMED');
  return payment;
}
class PaymentRequestError extends Error {
  constructor(code: string, readonly status: number) {super(code);}
}
async function paymentRequest(path: string, signal: AbortSignal, body?: FormData | Record<string, unknown>): Promise<Record<string, unknown>> {
  const multipart = body instanceof FormData;
  const response = await fetch(path, {method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal,
    ...(body ? {headers: multipart ? undefined : {'Content-Type': 'application/json'}, body: multipart ? body : JSON.stringify(body)} : {})});
  let result: Record<string, unknown> = {};
  try { result = await response.json(); } catch { /* Safe generic error below. */ }
  if (!response.ok) throw new PaymentRequestError(typeof result.error === 'string' ? result.error : response.status === 401 ? 'UNAUTHORIZED' : response.status === 403 ? 'FORBIDDEN' : 'PAYMENT_REQUEST_FAILED', response.status);
  return result;
}
const dhakaDate = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
const normalize = (key: PassportField, value: string) => {
  const trimmed = value.trim();
  if (key === 'sex') return ({M: 'Male', F: 'Female', X: 'Unspecified'} as Record<string, string>)[trimmed.toUpperCase()] ?? trimmed;
  if (key === 'type' && trimmed.toUpperCase() === 'P') return 'Normal';
  if (key === 'countryCode' && trimmed.toUpperCase() === 'BGD') return 'Bangladesh';
  return ['passportNo', 'firstName', 'lastName', 'pob', 'father'].includes(key) ? trimmed.toUpperCase() : trimmed;
};
const localizedValue = (key: PassportField, value: string, language: Language) => {
  if (language !== 'bn') return value;
  const displays: Record<string, string> = {Male: 'পুরুষ', Female: 'নারী', Unspecified: 'অনির্দিষ্ট', Normal: 'সাধারণ', Bangladesh: 'বাংলাদেশ', Bangladeshi: 'বাংলাদেশি', BANGLADESHI: 'বাংলাদেশি'};
  return ['sex', 'type', 'countryCode', 'nationality'].includes(key) ? displays[value] ?? value : value;
};
const restoredValue = (value: string) => ({'পুরুষ': 'Male', 'নারী': 'Female', 'অনির্দিষ্ট': 'Unspecified', 'সাধারণ': 'Normal', 'বাংলাদেশ': 'Bangladesh', 'বাংলাদেশি': 'Bangladeshi'} as Record<string, string>)[value] ?? value;
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function invalidFields(fields: PassportReaderFields) {
  const invalid = passportFieldKeys.filter(key => !fields[key].trim() || dateKeys.has(key) && !validDate(fields[key]));
  if (validDate(fields.dob) && fields.dob >= dhakaDate()) invalid.push('dob');
  if (validDate(fields.doi) && validDate(fields.doe) && fields.doe <= fields.doi) invalid.push('doe');
  if (validDate(fields.dob) && validDate(fields.doi) && fields.dob >= fields.doi) invalid.push('doi');
  if (!/^[A-Z0-9]{5,20}$/.test(fields.passportNo)) invalid.push('passportNo');
  if (!/^\+?[0-9 ()-]{7,24}$/.test(fields.emergencyPhone)) invalid.push('emergencyPhone');
  if (fields.firstName.length + fields.lastName.length + 1 > 160) invalid.push('firstName', 'lastName');
  return Array.from(new Set(invalid));
}
function errorText(code: string) {
  const messages: Record<string, [string, string]> = {
    PASSPORT_ALREADY_EXISTS: ['এই এজেন্সিতে পাসপোর্টটি আগে থেকেই আছে।', 'This passport is already registered in this agency.'],
    PREVIEW_READ_ONLY: ['প্রিভিউতে রেজিস্ট্রেশন সংরক্ষণ করা যাবে না।', 'Registration cannot be saved in preview mode.'],
    PASSPORT_READER_DISABLED: ['এই এজেন্সির পাসপোর্ট রিডার বন্ধ আছে।', 'Passport Reader is disabled for this agency.'],
    READER_DISABLED: ['এই এজেন্সির পাসপোর্ট রিডার বন্ধ আছে।', 'Passport Reader is disabled for this agency.'],
    UPLOAD_FAILED: ['ফাইল আপলোড হয়নি। আবার চেষ্টা করুন।', 'The file could not be uploaded. Please retry.'],
    CENTRAL_SERVICE_REQUIRED: ['আগে প্রয়োজনীয় কেন্দ্রীয় সেবা সম্পন্ন করুন।', 'Complete the required central service first.'],
    STAFF_OWN_ASSIGNMENT_REQUIRED: ['শুধু নিজের নামে পাসপোর্ট এন্ট্রি করা যাবে।', 'You can register passports only under your own staff name.'],
    CENTRAL_SERVICE_PAYMENT_REQUIRED: ['প্রয়োজনীয় কেন্দ্রীয় সেবার পেমেন্ট বাকি আছে।', 'Payment for the required central service is pending.'],
    CATEGORY_RATE_UNAVAILABLE: ['এই ক্যাটাগরির রেট পাওয়া যায়নি।', 'The rate for this category is unavailable.'],
    SELECT_COMPANY_STAFF: ['এই এজেন্সির অনুমোদিত স্টাফ নির্বাচন করুন।', 'Select an approved staff member from this agency.'],
    UNAUTHORIZED: ['আবার লগইন করে চেষ্টা করুন।', 'Please sign in again and retry.'],
    FORBIDDEN: ['এই কাজের অনুমতি নেই।', 'You do not have permission for this action.'],
    MEDICAL_EXEMPTION_MONTHLY_LIMIT: ['এই মাসে AL ISLAH-এর মেডিকেল ছাড়া ১০টি এন্ট্রির সীমা পূর্ণ হয়েছে।', 'AL ISLAH has reached this month’s limit of 10 entries without a new medical.'],
    INVALID_MEDICAL_ENTRY_MODE: ['মেডিকেলের অপশনটি সঠিকভাবে নির্বাচন করুন।', 'Select a valid medical entry option.'],
    MEDICAL_ENTRY_UNAVAILABLE: ['মেডিকেল এন্ট্রির তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।', 'Medical entry information is unavailable. Please retry.'],
  };
  return (messages[code] ?? ['কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।', 'The request could not be completed. Please retry.']) as [string, string];
}
async function jsonRequest(path: string, body: unknown, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetch(path, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), signal});
  let value: Record<string, unknown> = {};
  try { value = await response.json(); } catch { /* Non-JSON failures have a safe generic message. */ }
  if (!response.ok) throw Error(typeof value.error === 'string' ? value.error : response.status === 401 ? 'UNAUTHORIZED' : response.status === 403 ? 'FORBIDDEN' : 'REQUEST_FAILED');
  return value;
}

function UploadCard({kind, file, onChange, disabled, language}: {kind: 'passport' | 'photo'; file: File | null; onChange: (file: File | null) => void; disabled: boolean; language: Language}) {
  const previewImage=useCallback((node:HTMLImageElement|null)=>{if(!node||!file)return;const url=URL.createObjectURL(file);node.src=url;return()=>URL.revokeObjectURL(url);},[file]);
  const bn = language === 'bn';
  const title = kind === 'passport' ? (bn ? 'পাসপোর্ট কপি' : 'Passport Copy') : (bn ? 'যাত্রীর ছবি' : 'Passenger Photo');
  const Icon = kind === 'passport' ? BookOpen : ImagePlus;
  return <section className={s.uploadCard}>
    <h3><Icon size={15}/>{title}<b className={s.required}>*</b></h3>
    <div className={s.uploadArt} data-kind={kind}>
      {file && file.type !== 'application/pdf' ? <img ref={previewImage} alt={title}/> : file?.type === 'application/pdf' ? <span className={s.fileIllustration}><FileText size={38}/><b>PDF</b></span> : <span className={s.fileIllustration}><Icon size={38}/></span>}
    </div>
    <div className={s.fileMeta}><strong title={file?.name}>{file?.name || (bn ? 'ফাইল নির্বাচন করুন' : 'Choose a file')}</strong><small>{kind === 'passport' ? 'JPG, PNG, WebP, PDF' : 'JPG, PNG, WebP'} · {bn ? '৫ এমবি' : '5 MB'}</small></div>
    <div className={s.uploadActions}><label className={s.button} aria-disabled={disabled}><Upload size={13}/>{file ? (bn ? 'পরিবর্তন' : 'Replace') : (bn ? 'আপলোড' : 'Upload')}<input type="file" aria-label={title} disabled={disabled} accept={kind === 'passport' ? 'image/jpeg,image/png,image/webp,application/pdf' : 'image/jpeg,image/png,image/webp'} onChange={event => {onChange(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = '';}}/></label>{file && <button className={s.iconButton} type="button" disabled={disabled} onClick={() => onChange(null)} aria-label={bn ? `${title} সরান` : `Remove ${title}`}><Trash2 size={14}/></button>}</div>
  </section>;
}

export async function downloadMedicalSlip(url: string, filename: string, signal: AbortSignal) {
  const response = await fetch(url, {signal, credentials: 'same-origin', cache: 'no-store'});
  if (!response.ok || !response.headers.get('content-type')?.toLowerCase().startsWith('application/pdf')) throw Error('SLIP_DOWNLOAD_FAILED');
  const blob = await response.blob();
  if (await blob.slice(0, 5).text() !== '%PDF-') throw Error('SLIP_DOWNLOAD_FAILED');
  if (signal.aborted) return;
  const objectUrl = URL.createObjectURL(blob), link = document.createElement('a');
  try {link.href = objectUrl; link.download = filename; document.body.appendChild(link); link.click();}
  finally {link.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);}
}

type PassportMedicalPaymentPanelProps = {company: CompanyId; passportId: number; language?: Language; initialPhotoUrl?: string};
export function PassportMedicalPaymentPanel(props: PassportMedicalPaymentPanelProps) {
  return <PassportMedicalPaymentContent key={`${props.company}:${props.passportId}`} {...props}/>;
}
function PassportMedicalPaymentContent({company, passportId, language = 'bn', initialPhotoUrl}: PassportMedicalPaymentPanelProps) {
  const [payment, setPayment] = useState<MedicalPayment | null>(null);
  const [medicalAlreadyCompleted, setMedicalAlreadyCompleted] = useState(false);
  const [configuration, setConfiguration] = useState<MedicalPaymentConfiguration | null>(null);
  const [confirmedAmount, setConfirmedAmount] = useState('');
  const [reference, setReference] = useState(''), [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState<'load' | 'submit' | 'download' | null>('load'), [error, setError] = useState<string | null>(null);
  const [slipDownload, setSlipDownload] = useState<'idle' | 'downloading' | 'started' | 'failed'>('idle');
  const [rejectedEvidence, setRejectedEvidence] = useState<{proof: File; reference: string} | null>(null);
  const [recoveredSubmission, setRecoveredSubmission] = useState(false);
  const [qrLoaded, setQrLoaded] = useState(false), [qrFailed, setQrFailed] = useState(false);
  const createRequestId = useRef<string | null>(null), proofRequestId = useRef<string | null>(null), pendingRequest = useRef<AbortController | null>(null), busyRef = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const money = payment ? (payment.amountMinor / 100).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB', {minimumFractionDigits: payment.amountMinor % 100 ? 2 : 0, maximumFractionDigits: 2}) : '';
  const qrUrl = configuration?.qrImageUrl;
  const configured = configuration?.enabled === true && typeof qrUrl === 'string' && /^\/payment-assets\/[a-zA-Z0-9._/-]+$/.test(qrUrl);
  const proofLimit = (MEDICAL_PROOF_MAX_BYTES / 1024 / 1024).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB');
  const parsedAmount = parseMedicalFee(confirmedAmount);
  const amountMatches = !!payment && parsedAmount !== null && medicalFeeMinor(parsedAmount) === payment.amountMinor;
  const amountMismatch = !!confirmedAmount.trim() && !amountMatches;
  const normalizedReference = reference.replace(/\s/g, '').toUpperCase();
  const evidenceRejected = !!proof && rejectedEvidence?.proof === proof && rejectedEvidence.reference === normalizedReference;
  const visibleError = error || (evidenceRejected ? 'PAYMENT_EVIDENCE_ALREADY_USED' : null);
  const ready = amountMatches && payment?.state === 'awaiting_proof' && configured && qrLoaded && !qrFailed && !!reference.trim() && !!proof && proof.size > 0 && proof.size <= MEDICAL_PROOF_MAX_BYTES && (MEDICAL_PROOF_MIMES as readonly string[]).includes(proof.type) && !busy && !evidenceRejected;

  const load = async (signal: AbortSignal) => {
      if (await savedMedicalMode(company, passportId, signal) === 'already_completed') return {medicalAlreadyCompleted: true, payment: null, configuration: null};
      let result = await paymentRequest(`/api/medical-payments?company=${encodeURIComponent(company)}&passportId=${passportId}`, signal);
      const config = paymentConfiguration(result.configuration);
      if (!config.enabled && !result.payment) throw Error('PAYMENT_NOT_CONFIGURED');
      if (!result.payment) {
        createRequestId.current ??= crypto.randomUUID();
        result = await paymentRequest('/api/medical-payments', signal, {action: 'create', company, passportId, requestId: createRequestId.current});
      }
      return {payment: confirmedPayment(result.payment, company, passportId), configuration: paymentConfiguration(result.configuration)};
  };
  const applyLoad = (result: {payment: MedicalPayment | null; configuration: MedicalPaymentConfiguration | null; medicalAlreadyCompleted?: boolean}) => {
    if (result.medicalAlreadyCompleted) {setMedicalAlreadyCompleted(true); setPayment(null); setConfiguration(null); return;}
    if (!result.payment || !result.configuration) throw Error('PAYMENT_UNCONFIRMED');
    setMedicalAlreadyCompleted(false);
    if (result.configuration.qrImageUrl !== configuration?.qrImageUrl) setQrLoaded(false);
    setConfiguration(result.configuration); setPayment(result.payment);
    if (result.payment.state !== 'awaiting_proof') {setProof(null); setRejectedEvidence(null); if (fileInput.current) fileInput.current.value = '';}
  };
  const readExisting = async (record: MedicalPayment, signal: AbortSignal) => {
    const result = await paymentRequest(`/api/medical-payments?company=${encodeURIComponent(company)}&paymentId=${encodeURIComponent(record.id)}`, signal);
    const saved = confirmedPayment(result.payment, company, passportId);
    if (saved.id !== record.id || saved.passportNo !== record.passportNo || saved.amountMinor !== record.amountMinor) throw Error('PAYMENT_UNCONFIRMED');
    return {payment: saved, configuration: paymentConfiguration(result.configuration)};
  };
  useEffect(() => {
    const abort = new AbortController(); pendingRequest.current = abort;
    void load(abort.signal).then(result => {if (!abort.signal.aborted) applyLoad(result);})
      .catch(cause => {if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'PAYMENT_REQUEST_FAILED');})
      .finally(() => {if (!abort.signal.aborted) setBusy(null);});
    return () => {abort.abort(); pendingRequest.current?.abort();};
    // A saved passport determines the server-authoritative payment and amount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company, passportId]);
  const refresh = () => {if (busyRef.current || busy) return; setBusy('load'); setError(null); const abort = new AbortController(); pendingRequest.current?.abort(); pendingRequest.current = abort;
    void (payment ? readExisting(payment, abort.signal) : load(abort.signal)).then(result => {if (!abort.signal.aborted) applyLoad(result);})
      .catch(cause => {if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'PAYMENT_REQUEST_FAILED');})
      .finally(() => {if (!abort.signal.aborted) setBusy(null);});};
  const chooseProof = (input: HTMLInputElement) => {
    const file = input.files?.[0] ?? null; proofRequestId.current = null; setError(null); setProof(null);
    if (file && (!(MEDICAL_PROOF_MIMES as readonly string[]).includes(file.type) || file.size <= 0 || file.size > MEDICAL_PROOF_MAX_BYTES)) {input.value = ''; setError('PAYMENT_PROOF_INVALID'); return;}
    setProof(file);
  };
  const paymentDocumentUrl = (record: MedicalPayment, kind: 'slip' | 'receipt') => `/api/medical-payments/${encodeURIComponent(record.id)}/document?company=${encodeURIComponent(company)}&type=${kind}&language=${kind==='slip'?(record.slipLanguage??language):language}`;
  const startSlipDownload = async (record: MedicalPayment, signal: AbortSignal) => {
    setSlipDownload('downloading');
    try {
      await downloadMedicalSlip(paymentDocumentUrl(record, 'slip'), `medical-slip-${record.passportNo.replace(/[^a-z0-9-]/gi, '')}-${language}.pdf`, signal);
      if (!signal.aborted) setSlipDownload('started');
    } catch {if (!signal.aborted) setSlipDownload('failed');}
  };
  const submitProof = async () => {
    if (!ready || !proof || !payment || busyRef.current) return;
    busyRef.current = true; setBusy('submit'); setError(null);
    const abort = new AbortController(); pendingRequest.current = abort;
    proofRequestId.current ??= crypto.randomUUID();
    const body = new FormData(); body.set('company', company); body.set('paymentId', payment.id); body.set('requestId', proofRequestId.current); body.set('reference', reference.trim()); body.set('amount', parsedAmount!); body.set('file', proof); body.set('language', language);
    try {
      const result = await paymentRequest('/api/medical-payments/proof', abort.signal, body);
      const next = confirmedPayment(result.payment, company, passportId);
      if (next.id !== payment.id || next.state === 'awaiting_proof') throw Error('PAYMENT_SUBMISSION_UNCONFIRMED');
      if (abort.signal.aborted) return;
      setPayment(next); setProof(null); if (fileInput.current) fileInput.current.value = '';
      await startSlipDownload(next, abort.signal);
    } catch (cause) {
      if (abort.signal.aborted) return;
      const code = cause instanceof Error ? cause.message : 'PAYMENT_REQUEST_FAILED';
      if (code === 'PAYMENT_EVIDENCE_ALREADY_USED') setRejectedEvidence({proof, reference: normalizedReference});
      // A lost response can follow a committed submission. Read the existing payment once;
      // never create a payment or replay the POST while resolving an uncertain result.
      if (!(cause instanceof PaymentRequestError) || cause.status >= 500 || code === 'PAYMENT_ALREADY_SUBMITTED' || code === 'PAYMENT_STATE_CHANGED') {
        try {
          const result = await paymentRequest(`/api/medical-payments?company=${encodeURIComponent(company)}&paymentId=${encodeURIComponent(payment.id)}`, abort.signal);
          const saved = confirmedPayment(result.payment, company, passportId);
          if (saved.id === payment.id && saved.passportNo === payment.passportNo && saved.amountMinor === payment.amountMinor && saved.state !== 'awaiting_proof') {
            if (!abort.signal.aborted) {
              setPayment(saved); setProof(null); setRejectedEvidence(null); setRecoveredSubmission(true);
              if (fileInput.current) fileInput.current.value = '';
            }
            return;
          }
        } catch { /* Keep the original failure and retry identity if the read is inconclusive. */ }
      }
      if (!abort.signal.aborted) setError(code);
    }
    finally {if (!abort.signal.aborted) {setBusy(null); busyRef.current = false;}}
  };
  const paymentErrors: Record<string, [string, string]> = {
    PAYMENT_EVIDENCE_ALREADY_USED: ['এই স্ক্রিনশট বা ট্রানজেকশন রেফারেন্স অন্য পেমেন্টে আগে ব্যবহার হয়েছে। এই যাত্রীর সঠিক স্ক্রিনশট ও রেফারেন্স দিন; আবার টাকা পাঠাবেন না বা রেজিস্ট্রেশন করবেন না।', 'This screenshot or transaction reference has already been used for another payment. Provide this passenger’s correct screenshot and reference; do not pay or register again.'],
    INVALID_PAYMENT_REFERENCE: ['সঠিক ট্রানজেকশন আইডি / রেফারেন্স দিন। অন্তত ৩টি ইংরেজি অক্ষর বা সংখ্যা থাকতে হবে।', 'Enter the correct transaction ID / reference with at least 3 English letters or digits.'],
    PAYMENT_PROOF_CHANGED: ['স্ক্রিনশটটি যাচাই করা যায়নি। পেমেন্টের মূল JPG, PNG বা WebP ছবিটি আবার বেছে নিন।', 'The screenshot could not be verified. Select the original JPG, PNG or WebP payment image again.'],
    VERIFIED_SCREENSHOT_REQUIRED: ['পেমেন্টের স্ক্রিনশট যাচাই সম্পন্ন হয়নি। একই যাত্রীর তথ্য রেখে আবার চেষ্টা করুন।', 'Screenshot verification is incomplete. Retry using this passenger’s existing payment.'],
    PAYMENT_UPLOAD_RATE_LIMITED: ['অল্প সময়ে অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর একই পেমেন্টে আবার চেষ্টা করুন।', 'There have been too many attempts. Wait a while, then retry this existing payment.'],
    PAYMENT_ALREADY_SUBMITTED: ['এই পেমেন্টের তথ্য আগে জমা হয়েছে। অবস্থা হালনাগাদ করুন; আবার টাকা পাঠাবেন না।', 'This payment has already been submitted. Refresh its status; do not pay again.'],
    PAYMENT_PROOF_UPLOAD_FAILED: ['স্ক্রিনশট আপলোড সম্পন্ন হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন; আবার টাকা পাঠাবেন না।', 'The screenshot upload did not finish. Check your connection and retry; do not pay again.'],
    PAYMENT_PROOF_UPLOAD_INCOMPLETE: ['আপলোড করা স্ক্রিনশট নিশ্চিত করা যায়নি। একই পেমেন্টে আবার চেষ্টা করুন; আবার টাকা পাঠাবেন না।', 'The uploaded screenshot could not be confirmed. Retry this existing payment; do not pay again.'],
    UNAUTHORIZED: ['লগইনের মেয়াদ শেষ হয়েছে। আবার লগইন করে এই যাত্রীর পেমেন্ট খুলুন; নতুন রেজিস্ট্রেশন করবেন না।', 'Your session has expired. Sign in again and open this passenger’s payment; do not register again.'],
    FORBIDDEN: ['এই পেমেন্ট জমা দেওয়ার অনুমতি নেই। অনুমোদিত অ্যাকাউন্ট দিয়ে খুলুন।', 'You do not have permission to submit this payment. Open it with an authorized account.'],
    MEDICAL_ALREADY_COMPLETED: ['এই যাত্রীর মেডিকেল আগে সম্পন্ন হিসেবে এন্ট্রি করা হয়েছে। নতুন মেডিকেল পেমেন্ট প্রয়োজন নেই।', 'This passenger was registered with medical already completed. No new medical payment is required.'],
    MEDICAL_PAYMENT_ACCESS_DENIED: ['এই পেমেন্ট জমা দেওয়ার অনুমতি নেই। অনুমোদিত অ্যাকাউন্ট দিয়ে খুলুন।', 'You do not have permission to submit this payment. Open it with an authorized account.'],
  };
  const errorAliases: Record<string, string> = {SIGN_IN_REQUIRED: 'UNAUTHORIZED', INVALID_SESSION: 'UNAUTHORIZED', ACCESS_DENIED: 'FORBIDDEN'};
  const specificError = visibleError ? paymentErrors[errorAliases[visibleError] ?? visibleError] : undefined;
  const errorMessage = visibleError === 'PAYMENT_PROOF_INVALID' || visibleError === 'INVALID_PAYMENT_PROOF'
    ? t(`${proofLimit} এমবির মধ্যে সঠিক JPG, PNG বা WebP স্ক্রিনশট দিন।`, `Choose a valid JPG, PNG or WebP screenshot up to ${proofLimit} MB.`)
    : visibleError === 'PAYMENT_NOT_CONFIGURED' || visibleError === 'MEDICAL_PAYMENT_NOT_CONFIGURED' || !configured && !!configuration
      ? t('এই এজেন্সির পেমেন্ট কিউআর এখনো প্রস্তুত নয়। পেমেন্ট পাঠাবেন না।', 'This agency’s payment QR is not ready. Do not send a payment.')
      : specificError ? t(...specificError) : t('পেমেন্টের সর্বশেষ অবস্থা পাওয়া যায়নি। অবস্থা হালনাগাদ করে আবার চেষ্টা করুন; আবার টাকা পাঠাবেন না বা রেজিস্ট্রেশন করবেন না।', 'The latest payment status could not be retrieved. Refresh the status and retry; do not pay or register again.');
  const documentUrl = (kind: 'slip' | 'receipt') => paymentDocumentUrl(payment!, kind);
  const photo = payment?.photoUrl || initialPhotoUrl;
  if (medicalAlreadyCompleted) return <section className={s.paymentState} role="status"><span className={s.paymentStateIcon}><Check size={23}/></span><h3>{t('মেডিকেল আগে সম্পন্ন', 'Medical already completed')}</h3><p>{t('নতুন মেডিকেল পেমেন্ট বা স্লিপ প্রয়োজন নেই।', 'No new medical payment or referral slip is required.')}</p></section>;
  return <section className={s.payment} aria-label={t('মেডিক্যাল পেমেন্ট', 'Medical payment')} aria-busy={!!busy}>
    {!payment && busy === 'load' && <div className={s.paymentState} role="status"><Loader2 className={s.spinner} size={24}/><p>{t('সংরক্ষিত পেমেন্টের তথ্য আনা হচ্ছে…', 'Loading saved payment details…')}</p></div>}
    {payment && <>
      <div className={s.paymentSummary}>
        <div className={s.paymentBill}><span><HeartPulse size={20}/>{t('মেডিক্যাল ফি', 'Medical Fee')}</span><strong>৳ {money}</strong></div>
        <div className={s.paymentPerson}>
          <div className={s.paymentPersonHead}><PaymentPassengerPhoto src={photo} className={s.paymentPhoto} language={language}/><div><small>{t('যাত্রীর তথ্য', 'Passenger details')}</small><strong>{payment.candidateName}</strong></div></div>
          <div className={s.paymentMeta}><div><BookOpen size={17}/><div><span>{t('পাসপোর্ট নম্বর', 'Passport number')}</span><strong>{payment.passportNo}</strong></div></div><div><Phone size={17}/><div><span>{t('যাত্রী / এজেন্টের ফোন', 'Passenger / Agent phone')}</span><strong>{payment.phone || '—'}</strong></div></div></div>
        </div>
      </div>
      {payment.state === 'awaiting_proof' ? <div className={s.qrCheckout}>
        <div className={s.qrInstructions}><ScanLine size={20}/><div><strong>{t('উপরে দেখানো অঙ্কটিই পরিশোধ করুন', 'Pay the exact amount shown above')}</strong><p>{t('বিকাশ বা বাংলা QR সমর্থিত ব্যাংক অ্যাপ থেকে QR কোড স্ক্যান করে পেমেন্ট করুন।', 'Scan the QR code using bKash or a Bangla QR supported bank app to pay.')}</p></div></div>
        <div className={s.qrVisual}>{configured && !qrFailed ? <div className={s.qrFrame}><img src={qrUrl} alt={t('পেমেন্টের বাংলা কিউআর কোড', 'Bangla QR payment code')} onLoad={() => setQrLoaded(true)} onError={() => {setQrFailed(true); setQrLoaded(false);}}/></div> : <div className={s.qrUnavailable}><LockKeyhole size={23}/><span>{t('পেমেন্ট কিউআর প্রস্তুত নয়', 'Payment QR unavailable')}</span></div>}{configured && configuration?.qrDocumentUrl === '/payment-assets/alislah-bangla-qr.pdf' && <a className={s.qrPdfLink} href="/payment-assets/bank-details.html" target="_blank" rel="noopener noreferrer"><FileText size={12}/>{t('বাংলা QR কোড দেখুন', 'View Bangla QR Code')}</a>}</div>
        <div className={s.qrFields}>
          <div className={s.qrEntryRow}><label className={s.field} data-invalid={amountMismatch || undefined}><span>{t('পরিশোধের অঙ্ক', 'Amount to Pay')}<b className={s.required} aria-hidden="true">*</b></span><input name="payment_amount" type="text" inputMode="decimal" value={confirmedAmount} required disabled={!!busy || !configured || qrFailed} placeholder="0.00" autoComplete="off" aria-invalid={amountMismatch || undefined} aria-describedby="medical-payment-message" onChange={event => {setConfirmedAmount(event.target.value); proofRequestId.current = null; setError(null);}}/></label><label className={s.field}><span>{t('ট্রানজেকশন আইডি / রেফারেন্স', 'Transaction ID / Reference')}<b className={s.required} aria-hidden="true">*</b></span><input name="payment_reference" value={reference} required disabled={!!busy || !configured || qrFailed} maxLength={100} autoComplete="off" spellCheck={false} aria-describedby="medical-payment-message" onChange={event => {setReference(event.target.value); proofRequestId.current = null; setError(null);}}/></label></div>
          <label className={s.proofUpload} aria-disabled={!!busy || !configured || qrFailed}><strong><Upload size={15}/>{t('পেমেন্টের স্ক্রিনশট', 'Payment screenshot')}<b className={s.required} aria-hidden="true">*</b></strong><span>{proof?.name || t(`JPG, PNG বা WebP · সর্বোচ্চ ${proofLimit} এমবি`, `JPG, PNG or WebP · Up to ${proofLimit} MB`)}</span><input ref={fileInput} name="payment_proof" type="file" required disabled={!!busy || !configured || qrFailed} accept={MEDICAL_PROOF_MIMES.join(',')} aria-label={t('পেমেন্টের স্ক্রিনশট', 'Payment screenshot')} aria-describedby="medical-payment-message" onChange={event => chooseProof(event.currentTarget)}/></label>
          <button type="button" className={`${s.button} ${s.primary} ${s.qrSubmit}`} disabled={!ready} onClick={submitProof}>{busy === 'submit' ? <Loader2 className={s.spinner} size={15}/> : <ArrowRight size={15}/>} {busy === 'submit' ? t('জমা হচ্ছে…', 'Submitting…') : t('পেমেন্ট জমা দিন ও স্লিপ ডাউনলোড', 'Submit Payment & Download Slip')}</button>
          <p className={s.paymentNotice} id="medical-payment-message" data-error={amountMismatch || qrFailed || !configured || undefined}>{amountMismatch ? t('অঙ্কটি উপরের মেডিকেল ফি-এর সঙ্গে মিলতে হবে।', 'The amount must match the medical fee above.') : qrFailed || !configured ? t('কিউআর লোড হয়নি। পেমেন্ট পাঠাবেন না; আবার চেষ্টা করুন।', 'The QR did not load. Do not pay; retry.') : t('অঙ্ক মিলিয়ে রেফারেন্স ও স্ক্রিনশট দিন।', 'Match the amount and provide a reference and screenshot.')}</p>
        </div>
      </div> : <div className={s.paymentState} role="status" aria-live="polite"><span className={s.paymentStateIcon}>{payment.state === 'completed' ? <Check size={23}/> : <Clock3 size={23}/>}</span><h3>{payment.state === 'completed' ? t('পেমেন্ট সম্পূর্ণ', 'Payment completed') : t('মাস্টারের যাচাইয়ের অপেক্ষায়', 'Awaiting Master confirmation')}</h3><p>{payment.state === 'completed' ? t('পেমেন্ট যাচাই হয়েছে। রসিদ পাওয়া যাবে।', 'Payment has been verified. Your receipt is available.') : t('পেমেন্টের তথ্য জমা হয়েছে। মাস্টার যাচাই করার পর রসিদ পাওয়া যাবে।', 'Payment details have been submitted. The receipt becomes available after Master verification.')}</p><div className={s.paymentActions}><a className={`${s.button} ${s.primary}`} href={documentUrl('slip')} target="_blank" rel="noopener noreferrer"><FileText size={14}/>{t('মেডিকেল স্লিপ ডাউনলোড', 'Download Medical Slip')}</a>{payment.state === 'completed' ? <a className={s.button} href={documentUrl('receipt')} target="_blank" rel="noopener noreferrer"><ReceiptText size={14}/>{t('পেমেন্ট রসিদ', 'Payment receipt')}</a> : <button type="button" className={s.button} disabled><LockKeyhole size={14}/>{t('পেমেন্ট রসিদ', 'Payment receipt')}</button>}<button type="button" className={s.button} disabled={!!busy} onClick={refresh}><RefreshCw size={14} className={busy ? s.spinner : undefined}/>{t('অবস্থা হালনাগাদ', 'Refresh status')}</button></div>{slipDownload !== 'idle' && <p role={slipDownload === 'failed' ? 'alert' : 'status'}>{slipDownload === 'failed' ? t('পেমেন্টের তথ্য জমা হয়েছে। নিচের বাটনে চাপলে স্লিপ নতুন ট্যাবে খুলবে।', 'Payment details were saved. Use the button below to open the slip in a new tab.') : slipDownload === 'started' ? t('মেডিকেল স্লিপ ডাউনলোড শুরু হয়েছে।', 'Medical slip download started.') : t('মেডিকেল স্লিপ প্রস্তুত হচ্ছে…', 'Preparing medical slip…')}</p>}</div>}
    </>}
    {recoveredSubmission && payment && payment.state !== 'awaiting_proof' && <p className={s.paymentNotice} role="status">{t('সংরক্ষিত পেমেন্টের অবস্থা পাওয়া গেছে। আবার জমা দেওয়ার প্রয়োজন নেই।', 'The saved payment status was recovered. No resubmission is needed.')}{payment.reference ? ` ${t('রেফারেন্স', 'Reference')}: ${payment.reference}` : ''}</p>}
    {visibleError && <p className={s.error} role="alert"><AlertCircle size={15}/>{errorMessage}</p>}
    {(!payment || qrFailed || !configured || visibleError) && busy !== 'load' && <div className={s.paymentActions}><button type="button" className={s.button} disabled={!!busy} onClick={() => {if (qrFailed) {setQrFailed(false); setQrLoaded(false);} refresh();}}><RefreshCw size={14}/>{payment && visibleError ? t('অবস্থা হালনাগাদ', 'Refresh status') : t('আবার চেষ্টা করুন', 'Retry')}</button></div>}
  </section>;
}

export default function PassportReaderRegistration(props: PassportReaderRegistrationProps) {
  return <RegistrationForActor key={JSON.stringify([props.company,props.currentUser.id,props.currentUser.username,props.currentUser.role])} {...props}/>;
}

function RegistrationForActor({company, currentUser, categoriesList = [], staffList = [], selectedCountry = 'Saudi Arabia', onClose, onSuccess, onRegistered, onManualRegistration}: PassportReaderRegistrationProps) {
  const pathname=usePathname();
  const {language,setLanguage}=useStoredLanguage(passportRegistrationLanguageKey(currentUser.role,pathname));
  const [step, setStep] = useState<'upload' | 'review' | 'payment' | 'saved'>('upload');
  const [medicalConfiguration, setMedicalConfiguration] = useState<MedicalPaymentConfiguration | null>(null);
  const [medicalAlreadyCompleted, setMedicalAlreadyCompleted] = useState(false);
  const [medicalEntryCompany, setMedicalEntryCompany] = useState(company);
  const [medicalQuotaRevision, setMedicalQuotaRevision] = useState(0);
  const [medicalQuotaResult, setMedicalQuotaResult] = useState<{company: string; revision: number; quota: MedicalEntryQuota | null; error: boolean} | null>(null);
  const currentMedicalQuota = medicalQuotaResult?.company === company && medicalQuotaResult.revision === medicalQuotaRevision ? medicalQuotaResult : null;
  const medicalQuota = company === 'alislah' ? currentMedicalQuota?.quota ?? null : null;
  const medicalQuotaError = currentMedicalQuota?.error ?? false;
  if (medicalEntryCompany !== company) {
    setMedicalEntryCompany(company);
    setMedicalAlreadyCompleted(false);
  }
  const [registeredRecord, setRegisteredRecord] = useState<RegisteredPassport | null>(null);
  const [passportFile, setPassportFile] = useState<File | null>(null), [photoFile, setPhotoFile] = useState<File | null>(null);
  const [fields, setFields] = useState<PassportReaderFields>(blankFields);
  const [locked, setLocked] = useState<Partial<Record<PassportField, boolean>>>({});
  const [reviewFields, setReviewFields] = useState<PassportField[]>([]), [invalid, setInvalid] = useState<PassportField[]>([]);
  const [additionalOpen, setAdditionalOpen] = useState(false), [busy, setBusy] = useState<'upload' | 'read' | 'save' | null>(null);
  const [error, setError] = useState<[string, string] | null>(null), [canEnterManually, setCanEnterManually] = useState(false), [followupFailed, setFollowupFailed] = useState(false);
  const [business, setBusiness] = useState({mobile: '', category: '', rateType: 'Normal', date: dhakaDate(), medical_fee: '', staff: ['Admin', 'HR', 'Operations'].includes(currentUser.role ?? '') ? '' : currentUser.name ?? ''});
  // Saudi Hub services ordered with this passport (owner, 27 Nov 2026): service → quantity (documents for MOFA, else 1).
  const [services, setServices] = useState<Partial<Record<PriceBookService, number>>>({});
  const [servicesNotice, setServicesNotice] = useState<string | null>(null);
  const servicesTotalMinor = priceBook.reduce((sum, entry) => sum + (services[entry.service] ?? 0) * entry.internal.totalMinor, 0);
  const taka = (minor: number) => (minor / 100).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB');
  const dialog = useRef<HTMLDivElement>(null), form = useRef<HTMLFormElement>(null), additional = useRef<HTMLDetailsElement>(null), previousFocus = useRef<HTMLElement | null>(null);
  const pending = useRef<AbortController | null>(null), requestId = useRef<string | null>(null), saved = useRef<RegisteredPassport | null>(null), busyRef = useRef(false);
  const reservations = useRef({passport:new WeakMap<File,string>(),photo:new WeakMap<File,string>()});
  const uploadCache = useRef({passport: new Map<File, string>(), photo: new Map<File, string>()}), readCompleted = useRef(false), uploaded = useRef<{passportRef: string; photoRef: string} | null>(null), extractionId = useRef<string | undefined>(undefined);
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const selectedCategory = categoriesList.find(category => category.trade === business.category && (category.type || 'Normal') === business.rateType);
  const parsedRate = Number(String(selectedCategory?.rate ?? '0').replace(/,/g, ''));
  const amount = Number.isFinite(parsedRate) && parsedRate >= 0 ? parsedRate : 0;
  const canSelectStaff = ['Admin', 'HR', 'Operations'].includes(currentUser.role ?? '');
  const alreadyCompleted = company === 'alislah' && medicalAlreadyCompleted;
  const showPaymentStep = !alreadyCompleted && (medicalConfiguration?.enabled ?? company === 'alislah');
  const exemptionUnavailable = alreadyCompleted && (!medicalQuota || !medicalQuota.canRegister);

  useEffect(() => {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => {pending.current?.abort(); document.body.style.overflow = previousOverflow; previousFocus.current?.focus();};
  }, [currentUser.role]);

  useEffect(() => {
    const abort = new AbortController();
    void paymentRequest(`/api/medical-payments?company=${encodeURIComponent(company)}&action=config`, abort.signal)
      .then(result => {if (!abort.signal.aborted) setMedicalConfiguration(paymentConfiguration(result.configuration));})
      .catch(() => { /* Registration retries configuration before any save. */ });
    return () => abort.abort();
  }, [company]);

  useEffect(() => {
    if (company !== 'alislah') return;
    const abort = new AbortController();
    void paymentRequest(`/api/passport-reader/medical-entry?company=${encodeURIComponent(company)}`, abort.signal)
      .then(result => {if (!abort.signal.aborted) setMedicalQuotaResult({company, revision: medicalQuotaRevision, quota: medicalEntryQuota(result), error: false});})
      .catch(() => {if (!abort.signal.aborted) setMedicalQuotaResult({company, revision: medicalQuotaRevision, quota: null, error: true});});
    return () => abort.abort();
  }, [company, medicalQuotaRevision]);

  const changeFile = (kind: 'passport' | 'photo', file: File | null) => {
    setError(null);
    if (file && (file.size === 0 || file.size > maxBytes || ![...mimeTypes, ...(kind === 'passport' ? ['application/pdf'] : [])].includes(file.type))) {
      setError(kind === 'passport' ? ['জেপিজি, পিএনজি, ওয়েবপি বা পিডিএফ দিন; সর্বোচ্চ সাইজ ৫ এমবি।', 'Choose JPG, PNG, WebP or PDF up to 5 MB.'] : ['জেপিজি, পিএনজি বা ওয়েবপি ছবি দিন; সর্বোচ্চ সাইজ ৫ এমবি।', 'Choose a JPG, PNG or WebP photo up to 5 MB.']); return;
    }
    if (kind === 'passport') {readCompleted.current = false; setPassportFile(file); setFields(blankFields()); setLocked({}); setReviewFields([]); extractionId.current = undefined;}
    else setPhotoFile(file);
    uploaded.current = null; setCanEnterManually(false);
  };
  const upload = async (kind: 'passport' | 'photo', file: File, signal: AbortSignal) => {
    const cached = uploadCache.current[kind].get(file); if (cached) return cached;
    const reservation = company === 'alislah' ? undefined : reservations.current[kind].get(file) ?? crypto.randomUUID();
    if (reservation) reservations.current[kind].set(file, reservation);
    const ref = await uploadPassportFile(company, kind, file, reservation, signal);
    uploadCache.current[kind].set(file, ref);
    return ref;
  };
  const readPassport = async () => {
    if (busyRef.current || !passportFile || !photoFile) return;
    busyRef.current = true; setBusy('upload'); setError(null); setCanEnterManually(false);
    const abort = new AbortController(); pending.current = abort;
    try {
      const uploads = await Promise.allSettled([upload('passport', passportFile, abort.signal), upload('photo', photoFile, abort.signal)]);
      const failure = uploads.find(result => result.status === 'rejected');
      if (failure?.status === 'rejected') throw failure.reason;
      if (uploads[0].status !== 'fulfilled' || uploads[1].status !== 'fulfilled') throw Error('UPLOAD_FAILED');
      const passportRef = uploads[0].value, photoRef = uploads[1].value;
      uploaded.current = {passportRef, photoRef};
      if (readCompleted.current) {setStep('review'); return;}
      setBusy('read');
      const result = await jsonRequest('/api/passport-reader/extract', {company, passportRef}, abort.signal);
      const raw = result.fields && typeof result.fields === 'object' && !Array.isArray(result.fields) ? result.fields as Record<string, unknown> : {};
      const next = blankFields(); passportFieldKeys.forEach(key => {next[key] = normalize(key, typeof raw[key] === 'string' ? raw[key] : '');});
      setFields(next); setLocked(Object.fromEntries(passportFieldKeys.map(key => [key, !!next[key]])));
      setReviewFields(Array.isArray(result.reviewFields) ? result.reviewFields.filter((key): key is PassportField => passportFieldKeys.includes(key as PassportField)) : []);
      extractionId.current = typeof result.extractionId === 'string' ? result.extractionId : undefined;
      readCompleted.current = true; setInvalid([]); setStep('review');
      if (result.status === 'unreadable') setError(['কপির তথ্য স্পষ্ট পড়া যায়নি। তথ্য যাচাই করে পূরণ করুন।', 'The copy could not be read clearly. Review and complete the fields.']);
      else if (Array.isArray(result.warnings) && result.warnings.length) setError(['চিহ্নিত তথ্যগুলো কপির সঙ্গে মিলিয়ে নিন।', 'Check the highlighted fields against the passport copy.']);
    } catch (cause) {
      if (abort.signal.aborted) return;
      setError(errorText(cause instanceof Error ? cause.message : '')); setCanEnterManually(!!uploaded.current);
    } finally {if (!abort.signal.aborted) {setBusy(null); busyRef.current = false;}}
  };
  const close = () => {if (saved.current) onSuccess(); onClose();};
  const unlock = (key: PassportField) => {if (!busy) setLocked(value => ({...value, [key]: false}));};
  const finishField = (key: PassportField) => {
    const value = normalize(key, restoredValue(fields[key]));
    setFields(current => ({...current, [key]: value})); setLocked(current => ({...current, [key]: !!value && (!dateKeys.has(key) || validDate(value))}));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busyRef.current || saved.current || !uploaded.current) return;
    if (exemptionUnavailable) {setError(errorText(medicalQuota?.remaining === 0 ? 'MEDICAL_EXEMPTION_MONTHLY_LIMIT' : 'MEDICAL_ENTRY_UNAVAILABLE')); return;}
    const reviewedFields = Object.fromEntries(passportFieldKeys.map(key => [key, normalize(key, restoredValue(fields[key]))])) as PassportReaderFields;
    const missing = invalidFields(reviewedFields); setInvalid(missing); setError(null);
    if (missing.length) {
      if (missing.some(key => additionalKeys.includes(key))) setAdditionalOpen(true);
      setLocked(value => ({...value, [missing[0]]: false}));
      requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>(`[name="${missing[0]}"]`)?.focus());
      setError(['প্রয়োজনীয় তথ্যগুলো সঠিকভাবে পূরণ করুন।', 'Complete the required fields correctly.']); return;
    }
    if (!form.current?.reportValidity()) return;
    const selectedStaff = !canSelectStaff ? {id: currentUser.id, name: currentUser.name} : staffList.find(staff => staff.name === business.staff || staff.username === business.staff);
    const input: RegistrationInput = {fields: reviewedFields, business: {...business, ...(alreadyCompleted ? {medical_fee: '0'} : {}), ...(!canSelectStaff ? {staff: currentUser.name ?? ''} : {}), staffId: selectedStaff?.id === undefined ? undefined : String(selectedStaff.id), country: selectedCountry, amount}};
    busyRef.current = true; setBusy('save'); const abort = new AbortController(); pending.current = abort;
    requestId.current ??= crypto.randomUUID();
    try {
      const configuration = alreadyCompleted ? medicalConfiguration : medicalConfiguration ?? paymentConfiguration((await paymentRequest(`/api/medical-payments?company=${encodeURIComponent(company)}&action=config`, abort.signal)).configuration);
      if (configuration) setMedicalConfiguration(configuration);
      const needsMedicalPayment = !alreadyCompleted && configuration?.enabled === true;
      if (needsMedicalPayment) {
        const fee = parseMedicalFee(input.business.medical_fee);
        if (!fee) {
          setError(['শূন্যের বেশি সঠিক মেডিক্যাল ফি দিন; সর্বোচ্চ ১০,০০,০০০ টাকা ও দশমিকের পরে ২ ঘর।', 'Enter a medical fee above zero, up to 1,000,000 with at most two decimal places.']);
          form.current?.querySelector<HTMLInputElement>('[name="medical_fee"]')?.focus(); return;
        }
        input.business.medical_fee = fee;
      }
      const {amount: _amount, ...registrationBusiness} = input.business;
      const response = await jsonRequest('/api/passport-reader/register', {company, requestId: requestId.current, ...uploaded.current, extractionId: extractionId.current, fields: input.fields, input: registrationBusiness, ...(company === 'alislah' ? {medicalMode: alreadyCompleted ? 'already_completed' : 'new'} : {})}, abort.signal);
      if (response.company !== company || response.status !== 'saved' || !response.id || typeof response.unique_id !== 'string') throw Error('SAVE_UNCONFIRMED');
      if (alreadyCompleted && response.medicalMode !== 'already_completed' || !alreadyCompleted && response.medicalMode === 'already_completed') throw Error('SAVE_UNCONFIRMED');
      const record = response as RegisteredPassport; saved.current = record; setRegisteredRecord(record); setStep(needsMedicalPayment ? 'payment' : 'saved');
      // The ticked Saudi Hub services are recorded against the saved passport at the price book's internal price
      // (B2B rate type → b2b channel). A failure here leaves the registration intact and is shown, never hidden.
      const chosenServices = (Object.entries(services) as [PriceBookService, number][]).filter(([, quantity]) => quantity > 0)
        .map(([service, quantity]) => service === 'mofa_attestation' ? {service, quantity} : {service});
      let servicesOk = true;
      if (chosenServices.length) {
        try {
          await jsonRequest('/api/saudi-hub/services', {agency: company, requestId: requestId.current, passportNo: input.fields.passportNo, passportId: Number(record.id), channel: business.rateType === 'B2B' ? 'b2b' : 'internal', services: chosenServices}, abort.signal);
          setServicesNotice(null);
        } catch (cause) {
          servicesOk = false;
          const code = cause instanceof Error ? cause.message : '';
          setServicesNotice(t(`পাসপোর্ট সংরক্ষিত, কিন্তু সৌদি হাবের সেবাগুলো এখনো লেখা হয়নি (${code || 'সার্ভার'})। পরে পাসপোর্টের পাতা থেকে আবার যোগ করুন।`, `The passport is saved, but the Saudi Hub services were not recorded yet (${code || 'server'}). Add them again from the passport later.`));
        }
      }
      if (alreadyCompleted) setMedicalQuotaRevision(value => value + 1);
      try {await onRegistered?.(record, input, alreadyCompleted ? {medicalAlreadyCompleted: true} : needsMedicalPayment ? {medicalPayment: true} : undefined);} catch {setFollowupFailed(true); return;}
      if (!needsMedicalPayment && !alreadyCompleted && servicesOk) {onSuccess(); onClose();}
    } catch (cause) {if (!abort.signal.aborted) {const code = cause instanceof Error ? cause.message : ''; setError(errorText(code)); if (code === 'MEDICAL_EXEMPTION_MONTHLY_LIMIT') setMedicalQuotaRevision(value => value + 1);}}
    finally {if (!abort.signal.aborted) {busyRef.current = false; setBusy(null);}}
  };
  const field = (key: PassportField) => <label className={s.field} key={key} data-review={reviewFields.includes(key) || undefined} data-invalid={invalid.includes(key) || undefined}>
    <span>{labels[key][language === 'bn' ? 0 : 1]}<b className={s.required}>*</b>{reviewFields.includes(key) && <AlertCircle size={12} aria-label={t('কপির সঙ্গে মিলিয়ে নিন', 'Check against the passport')}/>}</span>
    <div className={s.fieldControl}><input name={key} value={locked[key] ? localizedValue(key, fields[key], language) : fields[key]} type={dateKeys.has(key) ? 'date' : 'text'} inputMode={key === 'emergencyPhone' ? 'tel' : 'text'} required readOnly={!!locked[key]} disabled={!!busy} maxLength={key === 'personalNo' ? 40 : 150} aria-invalid={invalid.includes(key)} title={locked[key] ? t('এডিট করতে ক্লিক করুন', 'Click to edit') : undefined} onClick={() => unlock(key)} onKeyDown={event => {if (event.key === 'Enter' && locked[key]) {event.preventDefault(); unlock(key);} else if (event.key === 'Enter') {event.preventDefault(); event.currentTarget.blur();}}} onChange={event => {setFields(value => ({...value, [key]: event.target.value})); setInvalid(value => value.filter(item => item !== key)); setReviewFields(value => value.filter(item => item !== key));}} onBlur={() => finishField(key)}/>{locked[key] && <LockKeyhole size={12} className={s.fieldLock} aria-hidden="true"/>}</div>
  </label>;

  return <div className={s.overlay}>
    <div className={s.dialog} data-step={step} data-company={company} data-role={currentUser.role ?? 'Admin'} ref={dialog} role="dialog" aria-modal="true" aria-labelledby="passport-registration-title" tabIndex={-1} lang={language} onKeyDown={event => {
      if (event.key === 'Escape' && !busyRef.current) {event.preventDefault(); close();}
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]') ?? []).filter(element => element.getClientRects().length > 0);
      const first = focusable[0], last = focusable.at(-1); if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {event.preventDefault(); last.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
    }}>
      <header className={s.header}><span className={s.headerIcon}><BookOpen size={19}/></span><div><h2 id="passport-registration-title">{t('নতুন রেজিস্ট্রেশন', 'New Registration')}</h2><small>{companies[company].name}</small></div><div className={s.headerActions}><button type="button" onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')} className={s.languageButton} aria-label={t('ইংরেজি ভাষা', 'Bengali language')}>{language === 'bn' ? 'EN' : 'বাংলা'}</button><button type="button" disabled={!!busy} onClick={close} className={s.closeButton} aria-label={t('বন্ধ করুন', 'Close')}><X size={19}/></button></div></header>
      {step !== 'saved' && <nav className={s.steps} aria-label={t('রেজিস্ট্রেশনের ধাপ', 'Registration steps')}><span aria-current={step === 'upload' ? 'step' : undefined}><b>{t('১', '1')}</b>{t('কপি ও ছবি', 'Copy & photo')}</span><ArrowRight size={13}/><span aria-current={step === 'review' ? 'step' : undefined}><b>{t('২', '2')}</b>{t('তথ্য যাচাই', 'Review details')}</span>{showPaymentStep && <><ArrowRight size={13}/><span aria-current={step === 'payment' ? 'step' : undefined}><b>{t('৩', '3')}</b>{t('পেমেন্ট', 'Payment')}</span></>}</nav>}
      <form ref={form} onSubmit={submit} noValidate>
        <div className={s.body}>
          {step === 'upload' && <div className={s.uploadGrid}><UploadCard kind="passport" file={passportFile} onChange={file => changeFile('passport', file)} disabled={!!busy} language={language}/><UploadCard kind="photo" file={photoFile} onChange={file => changeFile('photo', file)} disabled={!!busy} language={language}/></div>}
          {step === 'review' && <>
            <div className={s.sectionTitle}><h3><ScanText size={16}/>{t('পাসপোর্টের তথ্য', 'Passport information')}</h3><button className={s.button} type="button" disabled={!!busy} onClick={() => setStep('upload')}><BookOpen size={13}/>{t('কপি ও ছবি', 'Copy & photo')}</button></div>
            <div className={s.grid}>{passportFieldKeys.slice(0, 9).map(field)}</div>
            <details className={s.additional} open={additionalOpen} ref={additional} onToggle={event => setAdditionalOpen(event.currentTarget.open)}><summary>{t('অতিরিক্ত তথ্য', 'Additional information')}<ChevronDown size={15}/></summary><div className={s.grid}>{additionalKeys.map(field)}</div></details>
            <section className={s.business}><div className={s.sectionTitle}><h3><BriefcaseBusiness size={16}/>{t('রেজিস্ট্রেশনের তথ্য', 'Registration details')}</h3></div>
              <div className={s.grid}><label className={s.field}><span>{t('যাত্রী / এজেন্টের হোয়াটসঅ্যাপ নম্বর', 'Passenger / Agent WhatsApp No')}<b className={s.required}>*</b></span><input required name="mobile" type="tel" autoComplete="tel" value={business.mobile} disabled={!!busy} placeholder="01XXXXXXXXX" maxLength={24} pattern="[+]?[0-9 ()-]{7,24}" onChange={event => setBusiness(value => ({...value, mobile: event.target.value}))}/></label></div>
              <div className={s.grid}>
                <label className={s.field}><span>{t('রেটের ধরন', 'Rate Type')}<b className={s.required}>*</b></span><select required value={business.rateType} disabled={!!busy} onChange={event => setBusiness(value => ({...value, rateType: event.target.value, category: ''}))}><option value="Normal">{t('নরমাল রেট', 'Normal Rate')}</option><option value="B2B">{t('বিটুবি রেট', 'B2B Rate')}</option></select></label>
                <label className={s.field}><span>{t('ক্যাটাগরি', 'Category')}<b className={s.required}>*</b></span><select required value={business.category} disabled={!!busy} onChange={event => setBusiness(value => ({...value, category: event.target.value}))}><option value="">{t('কাজ নির্বাচন', 'Select Job')}</option>{categoriesList.filter(category => (category.type || 'Normal') === business.rateType).map((category, i) => <option key={`${category.trade}-${i}`} value={category.trade}>{category.trade}</option>)}</select></label>
                <label className={s.field}><span>{t('স্টাফ রেফারেন্স', 'Staff Reference')}<b className={s.required}>*</b></span><select required value={business.staff} disabled={!!busy || !canSelectStaff} onChange={event => setBusiness(value => ({...value, staff: event.target.value}))}><option value="">{t('স্টাফ নির্বাচন', 'Select Staff')}</option>{(canSelectStaff ? staffList : staffList.filter(staff => currentUser.id !== undefined ? String(staff.id) === String(currentUser.id) : staff.name === currentUser.name)).map((staff, i) => <option key={staff.id ?? staff.username ?? `${staff.name}-${i}`} value={staff.name}>{staff.name}</option>)}{!canSelectStaff && currentUser.name && !staffList.some(staff => currentUser.id !== undefined ? String(staff.id) === String(currentUser.id) : staff.name === currentUser.name) && <option value={currentUser.name}>{currentUser.name}</option>}</select></label>
              </div>
              {company === 'alislah' && <div className={s.medicalOption}>
                <label><input type="checkbox" name="medical_already_completed" checked={alreadyCompleted} disabled={!!busy || (!alreadyCompleted && !medicalQuota?.canRegister)} onChange={event => {setMedicalAlreadyCompleted(event.target.checked); setError(null);}}/><span>{t('মেডিকেল আগে সম্পন্ন', 'Medical already completed')}</span></label>
                <div className={s.medicalQuota} aria-live="polite">
                  <span>{medicalQuota ? t(`এই মাসে ${medicalQuota.remaining.toLocaleString('bn-BD')}টি বাকি / মোট ১০টি · AL ISLAH`, `${medicalQuota.remaining} left this month / 10 total · AL ISLAH`) : medicalQuotaError ? t('মাসের হিসাব পাওয়া যায়নি', 'Monthly balance unavailable') : t('মাসের হিসাব আসছে…', 'Loading monthly balance…')}</span>
                  <button type="button" disabled={!!busy} onClick={() => setMedicalQuotaRevision(value => value + 1)} aria-label={t('মাসের হিসাব হালনাগাদ', 'Refresh monthly balance')}><RefreshCw size={12}/></button>
                </div>
                {alreadyCompleted && <small>{t('নতুন মেডিকেল পেমেন্ট ও স্লিপ হবে না।', 'No new medical payment or referral slip.')}</small>}
                {medicalQuota?.remaining === 0 && <small className={s.medicalLimit}>{t('এই মাসের ১০টি এন্ট্রির সীমা পূর্ণ।', 'This month’s limit of 10 entries has been reached.')}</small>}
              </div>}
              <div className={s.fees} data-exempt={alreadyCompleted || undefined}>{!alreadyCompleted && <label className={s.field}><span>{t('মেডিক্যাল ফি', 'Medical Fee')}<b className={s.required}>*</b></span><input required type={showPaymentStep ? 'text' : 'number'} inputMode="decimal" min="0" max="1000000" step="1" name="medical_fee" disabled={!!busy} value={business.medical_fee} onChange={event => setBusiness(value => ({...value, medical_fee: event.target.value}))}/></label>}<label className={s.field}><span><LockKeyhole size={12}/>{t('ভিসা রেট (প্যাকেজ)', 'Visa Rate (Package)')}<b className={s.required}>*</b></span><input readOnly value={amount.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB')} aria-readonly="true"/></label></div>
              <div className={s.total}><span>{t('নির্ধারিত প্যাকেজ মূল্য', 'Agreed Package Value')}</span><strong>{amount.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB')} <small>৳</small></strong></div>
            </section>
            <section className={s.business} aria-labelledby="saudi-services-title"><div className={s.sectionTitle}><h3 id="saudi-services-title"><ClipboardList size={16}/>{t('সৌদি হাবের সেবা', 'Saudi Hub services')}</h3><small>{business.rateType === 'B2B' ? t('B2B দাম', 'B2B price') : t('অভ্যন্তরীণ দাম', 'Internal price')}</small></div>
              <p className={s.servicesHint}>{t('এই পাসপোর্টের জন্য যে সেবাগুলো নেবেন টিক দিন। দাম সব-সহ, দামের তালিকার বর্তমান সংস্করণ অনুযায়ী।', 'Tick the services ordered for this passport. Prices are all-inclusive, per the current price book version.')}</p>
              <ul className={s.services} role="list">{priceBook.map(entry => {const quantity = services[entry.service] ?? 0; const perDocument = entry.unit === 'document'; return <li key={entry.service} data-checked={quantity > 0 || undefined}>
                <label><input type="checkbox" name={`service-${entry.service}`} checked={quantity > 0} disabled={!!busy} onChange={event => setServices(value => ({...value, [entry.service]: event.target.checked ? 1 : 0}))}/><span><strong>{language === 'bn' ? entry.name.bn : entry.name.en}</strong><small>{language === 'bn' ? entry.internal.includes.bn : entry.internal.includes.en}</small></span></label>
                <span className={s.servicePrice}>{taka(entry.internal.totalMinor)} <small>৳{perDocument ? t('/কাগজ', '/document') : ''}</small></span>
                {perDocument && quantity > 0 && <label className={s.serviceQuantity}><span>{t('কাগজের সংখ্যা', 'Documents')}</span><input type="number" min={1} max={20} value={quantity} disabled={!!busy} onChange={event => setServices(value => ({...value, [entry.service]: Math.min(20, Math.max(1, Number(event.target.value) || 1))}))}/></label>}
              </li>;})}</ul>
              <div className={s.total}><span>{t('সৌদি হাবের সেবা মোট', 'Saudi Hub services total')}</span><strong>{taka(servicesTotalMinor)} <small>৳</small></strong></div>
            </section>
          </>}
          {step === 'payment' && registeredRecord && <><PassportMedicalPaymentPanel company={company} passportId={Number(registeredRecord.id)} language={language}/>{followupFailed && <p className={s.paymentNotice} role="alert">{t('রেজিস্ট্রেশন সংরক্ষিত আছে; কার্যক্রমের লগ নিশ্চিত করা যায়নি। নতুন করে রেজিস্ট্রেশন করবেন না।', 'Registration is saved; the activity log was not confirmed. Do not register again.')}</p>}</>}
          {servicesNotice && (step === 'saved' || step === 'payment') && <p className={s.paymentNotice} role="alert">{servicesNotice}</p>}
          {step === 'saved' && <div className={s.saved}><span><Check size={28}/></span><h3>{t('পাসপোর্ট সংরক্ষিত হয়েছে', 'Passport registered')}</h3><p>{registeredRecord?.unique_id}</p>{registeredRecord?.medicalMode === 'already_completed' && <p>{t('মেডিকেল আগে সম্পন্ন — নতুন পেমেন্ট বা স্লিপ নেই।', 'Medical already completed — no new payment or referral slip.')}</p>}{followupFailed && <p role="alert">{t('রেকর্ড সংরক্ষিত আছে; রিসিট বা নোটিফিকেশনের কাজ সম্পূর্ণ হয়নি। আবার রেজিস্ট্রেশন করবেন না।', 'The record is saved; receipt or notification follow-up did not finish. Do not register again.')}</p>}</div>}
          {error && <p className={s.error} role="alert"><AlertCircle size={15}/>{error[language === 'bn' ? 0 : 1]}</p>}
        </div>
        <footer className={s.footer}>
          {step === 'review' ? <button className={s.button} type="button" disabled={!!busy} onClick={() => setStep('upload')}><ArrowLeft size={14}/>{t('পেছনে', 'Back')}</button> : step === 'payment' ? <span className={s.paymentNotice}>{t('রেজিস্ট্রেশন সংরক্ষিত আছে', 'Registration saved')}</span> : <span/>}
          {step === 'upload' && <div className={s.footerActions}>{onManualRegistration && !passportFile && !photoFile && <button className={s.button} type="button" disabled={!!busy} onClick={onManualRegistration}>{t('ম্যানুয়াল রেজিস্ট্রেশন', 'Manual registration')}</button>}{canEnterManually && <button className={s.button} type="button" disabled={!!busy} onClick={() => {readCompleted.current = true; setStep('review'); setError(null);}}>{t('নিজে পূরণ করুন', 'Enter manually')}</button>}<button className={`${s.button} ${s.primary}`} type="button" disabled={!!busy || !passportFile || !photoFile} onClick={readPassport}>{busy ? <Loader2 className={s.spinner} size={15}/> : <ScanText size={15}/>}<span>{busy === 'upload' ? t('আপলোড হচ্ছে…', 'Uploading…') : busy === 'read' ? t('পড়া হচ্ছে…', 'Reading…') : t('পরবর্তী', 'Next')}</span>{!busy && <ArrowRight size={14}/>}</button></div>}
          {step === 'review' && <button className={`${s.button} ${s.primary}`} type="submit" disabled={!!busy || !business.category || exemptionUnavailable}>{busy ? <Loader2 className={s.spinner} size={15}/> : showPaymentStep ? <ArrowRight size={15}/> : <Save size={15}/>}<span>{busy ? t('সংরক্ষণ হচ্ছে…', 'Saving…') : showPaymentStep ? t('পরবর্তী: পেমেন্ট', 'Next Payment') : t('সংরক্ষণ', 'Save')}</span></button>}
          {step === 'payment' && <button className={s.button} type="button" disabled={!!busy} onClick={close}>{t('বন্ধ করুন', 'Close')}</button>}
          {step === 'saved' && <button className={`${s.button} ${s.primary}`} type="button" disabled={!!busy} onClick={() => {onSuccess(); onClose();}}>{busy ? <Loader2 className={s.spinner} size={15}/> : <Check size={15}/>} {t('সম্পন্ন', 'Done')}</button>}
        </footer>
      </form>
    </div>
  </div>;
}
