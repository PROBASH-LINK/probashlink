import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GlobalFonts, PDFDocument, loadImage, type CanvasRenderingContext2D, type SKRSContext2D, type Image } from '@napi-rs/canvas';
import sharp from 'sharp';

export type MedicalSlipPdfInput = {
  language: 'bn' | 'en';
  company: { nameEn: string; nameBn: string; rl: string };
  clinic: { nameEn: string; nameBn: string; addressEn: string; addressBn: string; landmarkEn?: string; landmarkBn?: string; code: string };
  passenger: { name: string; passportNo: string; dob: string | null; sex: string | null; nationality: string | null; photoBytes: Uint8Array | null };
  document: { reference: string; issuedAt: string; displayReference?: string };
};
export type MedicalPaymentReceiptDetails = { status: 'completed'; amountMinor: number; currency: 'BDT'; transactionReference: string; completedAt: string };
export type MedicalPaymentReceiptPdfInput = MedicalSlipPdfInput & { receipt: MedicalPaymentReceiptDetails };
export type MedicalPaymentDocumentData = MedicalSlipPdfInput & { receipt?: MedicalPaymentReceiptDetails };

export class MedicalPaymentPdfError extends Error {
  constructor(public readonly code: string) { super(code); }
}
const fail = (code: string): never => { throw new MedicalPaymentPdfError(code); };
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
function keys(value: unknown, allowed: string[]) {
  return record(value) && Object.keys(value).every(key => allowed.includes(key));
}
function text(value: unknown, max: number, multiline = false): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max && value === value.trim() &&
    !(multiline ? /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u : /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u).test(value);
}
function calendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function timestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) && calendarDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value));
}

/** Authorization and document eligibility are enforced by the server loader before this renderer. */
function validate(input: MedicalPaymentDocumentData, receipt: boolean) {
  if (!keys(input, ['language', 'company', 'clinic', 'passenger', 'document', ...(receipt ? ['receipt'] : [])]) || !['bn', 'en'].includes(input.language)) fail('MEDICAL_PDF_INVALID_INPUT');
  const { company, clinic, passenger, document } = input;
  if (!keys(company, ['nameEn', 'nameBn', 'rl']) || !text(company.nameEn, 160) || !text(company.nameBn, 160) || !text(company.rl, 30) ||
      !keys(clinic, ['nameEn', 'nameBn', 'addressEn', 'addressBn', 'landmarkEn', 'landmarkBn', 'code']) || !text(clinic.nameEn, 160) || !text(clinic.nameBn, 160) ||
      !text(clinic.addressEn, 500, true) || !text(clinic.addressBn, 500, true) || !text(clinic.code, 20) ||
      (clinic.landmarkEn !== undefined && !text(clinic.landmarkEn, 160)) || (clinic.landmarkBn !== undefined && !text(clinic.landmarkBn, 160)) ||
      !keys(passenger, ['name', 'passportNo', 'dob', 'sex', 'nationality', 'photoBytes']) || !text(passenger.name, 160) || !/^[A-Z0-9-]{4,24}$/.test(passenger.passportNo) ||
      !(passenger.dob === null || calendarDate(passenger.dob)) || !(passenger.sex === null || text(passenger.sex, 40)) || !(passenger.nationality === null || text(passenger.nationality, 80)) ||
      !(passenger.photoBytes === null || (passenger.photoBytes instanceof Uint8Array && passenger.photoBytes.length > 0 && passenger.photoBytes.length <= 5 * 1024 * 1024)) ||
      !keys(document, ['reference', 'issuedAt', 'displayReference']) || !text(document.reference, 100) || (document.displayReference !== undefined && !/^(MS|MR)-[0-9]{1,12}$/.test(document.displayReference)) || !timestamp(document.issuedAt)) fail('MEDICAL_PDF_INVALID_INPUT');
  if (receipt) {
    const value = input.receipt;
    if (!value) throw new MedicalPaymentPdfError('MEDICAL_RECEIPT_COMPLETION_REQUIRED');
    if (!keys(value, ['status', 'amountMinor', 'currency', 'transactionReference', 'completedAt']) || value.status !== 'completed') fail('MEDICAL_RECEIPT_COMPLETION_REQUIRED');
    if (!Number.isSafeInteger(value.amountMinor) || value.amountMinor <= 0 || value.amountMinor > 100_000_000 || value.currency !== 'BDT' ||
        !text(value.transactionReference, 160) || !timestamp(value.completedAt)) fail('MEDICAL_RECEIPT_INVALID_INPUT');
  }
  return input;
}
export function validateMedicalSlipPdfInput(input: MedicalSlipPdfInput): MedicalSlipPdfInput { return validate(input, false); }
export function validateMedicalPaymentReceiptPdfInput(input: MedicalPaymentReceiptPdfInput): MedicalPaymentReceiptPdfInput { validate(input, true); return input; }

const FONT_BN = 'Medical Slip Bengali';
const FONT_EN = 'Medical Slip Hind';
const FONT_EN_BOLD = 'Medical Slip Hind Bold';
const FONT_BN_BOLD = 'Medical Slip Bengali Bold';
let assetsReady: Promise<Image> | undefined;
function assets() {
  if (!assetsReady) assetsReady = Promise.all([
    readFile(join(process.cwd(), 'src/lib/central-services/fonts/HindSiliguri-Regular.ttf')),
    readFile(join(process.cwd(), 'src/lib/central-services/fonts/HindSiliguri-Regular.ttf')),
    readFile(join(process.cwd(), 'src/lib/central-services/fonts/HindSiliguri-Bold.ttf')),
    readFile(join(process.cwd(), 'public/images/master-dashboard/alislah-logo-20261018.jpg')),
    readFile(join(process.cwd(), 'public/mahmuda-site/assets/eff4a411c6e1.ttf')),
    readFile(join(process.cwd(), 'public/mahmuda-site/assets/10371d0a26ad.ttf')),
  ]).then(async ([bn, en, bold, logo, masterRegular, masterBold]) => {
    if (!GlobalFonts.register(bn, FONT_BN) || !GlobalFonts.register(en, FONT_EN) || !GlobalFonts.register(bold, FONT_EN_BOLD) || !GlobalFonts.register(bold, FONT_BN_BOLD)) fail('MEDICAL_PDF_FONT_UNAVAILABLE');
    if (!GlobalFonts.register(masterRegular, 'Receipt Master Regular') || !GlobalFonts.register(masterBold, 'Receipt Master Bold')) fail('MEDICAL_PDF_FONT_UNAVAILABLE');
    return loadImage(logo);
  }).catch(() => { assetsReady = undefined; return fail('MEDICAL_PDF_ASSETS_UNAVAILABLE'); });
  return assetsReady;
}
async function passengerImage(bytes: Uint8Array | null): Promise<Image | null> {
  if (!bytes) return null;
  try {
    const source = sharp(Buffer.from(bytes), { limitInputPixels: 20_000_000, animated: false });
    const meta = await source.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '') || (meta.pages ?? 1) > 1 || !meta.width || !meta.height) fail('MEDICAL_PDF_PHOTO_INVALID');
    const normalized = await source.rotate().resize({ width: 720, height: 960, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer();
    return await loadImage(normalized);
  } catch { return fail('MEDICAL_PDF_PHOTO_INVALID'); }
}

// The native PDF context supports drawImage; the package's PDF return type omits that shared method.
type PdfContext = CanvasRenderingContext2D & Pick<SKRSContext2D, 'drawImage'>;
const PAGE = { width: 595.276, height: 841.89 };
const C = { navy: '#103f88', blue: '#0b6dd1', cyan: '#16bbdc', ink: '#183745', teal: '#008797', muted: '#546c79', line: '#bcd7e3', red: '#b91c32' };
const labels = {
  en: { subtitle: 'MEDICAL CENTER REFERRAL', title: 'MEDICAL SLIP', reference: 'SLIP NO.', date: 'ISSUE DATE', details: 'PASSENGER DETAILS', name: 'PASSENGER NAME', passport: 'PASSPORT NO.', dob: 'DATE OF BIRTH', sex: 'SEX / GENDER', nationality: 'NATIONALITY', photo: 'PASSENGER PHOTO', missingPhoto: 'PHOTO NOT AVAILABLE', center: 'YOUR MEDICAL CENTER', code: 'MEDICAL CODE', note: 'NOTE: BRING YOUR ORIGINAL PASSPORT, TWO PHOTOGRAPHS AND NID/ID CARD.', signature: 'AUTHORIZED BY', receiptTitle: 'PAYMENT RECEIPT', receiptSubtitle: 'MASTER-CONFIRMED PAYMENT', receiptReference: 'RECEIPT NO.', received: 'AMOUNT RECEIVED', txn: 'TRANSACTION REFERENCE', completed: 'CONFIRMED ON', method: 'PAYMENT METHOD', methodValue: 'BANGLA QR', receiptNote: 'PAYMENT COMPLETED AND CONFIRMED BY MASTER.' },
  bn: { subtitle: 'মেডিকেল সেন্টারে যাওয়ার স্লিপ', title: 'মেডিকেল স্লিপ', reference: 'স্লিপ নং', date: 'ইস্যুর তারিখ', details: 'যাত্রীর তথ্য', name: 'যাত্রীর নাম', passport: 'পাসপোর্ট নং', dob: 'জন্ম তারিখ', sex: 'লিঙ্গ', nationality: 'জাতীয়তা', photo: 'যাত্রীর ছবি', missingPhoto: 'ছবি পাওয়া যায়নি', center: 'আপনার মেডিকেল সেন্টার', code: 'মেডিকেল কোড', note: 'নোট: অবশ্যই মূল পাসপোর্ট, দুই কপি ছবি ও এনআইডি/আইডি কার্ড সঙ্গে নিয়ে যাবেন।', signature: 'অনুমোদনকারী', receiptTitle: 'পেমেন্ট রসিদ', receiptSubtitle: 'মাস্টার কর্তৃক নিশ্চিত পেমেন্ট', receiptReference: 'রসিদ নং', received: 'প্রাপ্ত টাকার পরিমাণ', txn: 'লেনদেনের রেফারেন্স', completed: 'নিশ্চিত করার তারিখ', method: 'পেমেন্ট পদ্ধতি', methodValue: 'বাংলা কিউআর', receiptNote: 'মাস্টার কর্তৃক পেমেন্ট সম্পূর্ণ ও নিশ্চিত করা হয়েছে।' },
} as const;
function font(ctx: PdfContext, size: number, bold = false, bangla = false) {
  ctx.font = `normal ${size}px "${bangla ? bold ? FONT_BN_BOLD : FONT_BN : bold ? FONT_EN_BOLD : FONT_EN}"`;
}
function line(ctx: PdfContext, x: number, y: number, w: number, color: string = C.line) {
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineWidth = .65; ctx.strokeStyle = color; ctx.stroke();
}
function box(ctx: PdfContext, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, radius = 12, stroke?: string) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.lineWidth = .75; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function gradient(ctx: PdfContext, x: number, y: number, w: number, h: number, from: string, to: string) {
  const value = ctx.createLinearGradient(x, y, x + w, y + h); value.addColorStop(0, from); value.addColorStop(1, to); return value;
}
function fitted(ctx: PdfContext, value: string, width: number, size: number, min: number, bold = false, bangla = false) {
  for (let s = size; s >= min; s -= .25) { font(ctx, s, bold, bangla); if (ctx.measureText(value).width <= width) return s; }
  return fail('MEDICAL_PDF_TEXT_TOO_LONG');
}
function write(ctx: PdfContext, value: string, x: number, baseline: number, width: number, size = 11, color: string = C.ink, bold = false, bangla = false, min = 7, align: CanvasTextAlign = 'left') {
  fitted(ctx, value, width, size, min, bold, bangla); ctx.fillStyle = color; ctx.textAlign = align;
  ctx.fillText(value, x, baseline); ctx.textAlign = 'left';
}
function wrapped(ctx: PdfContext, value: string, width: number, size: number, bangla: boolean, maxLines: number) {
  for (let s = size; s >= 8; s -= .25) {
    font(ctx, s, false, bangla); const lines: string[] = []; let tooWide = false;
    for (const paragraph of value.split('\n')) {
      let current = '';
      for (const word of paragraph.split(/ +/u)) {
        if (ctx.measureText(word).width > width) { tooWide = true; break; }
        const next = current ? `${current} ${word}` : word;
        if (ctx.measureText(next).width > width) { lines.push(current); current = word; } else current = next;
      }
      if (current) lines.push(current);
    }
    if (!tooWide && lines.length <= maxLines) return { lines, size: s };
  }
  return fail('MEDICAL_PDF_TEXT_TOO_LONG');
}
function dateLabel(value: string, bn: boolean, timeZone = 'Asia/Dhaka') {
  return new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone }).format(new Date(value)).toUpperCase();
}
function field(ctx: PdfContext, label: string, value: string, x: number, y: number, w: number, bn: boolean, size = 11.5) {
  write(ctx, label, x, y, w, bn ? 10.4 : 8.5, C.muted, true, bn);
  write(ctx, value, x, y + 20, w, size, C.ink, true, /[\u0980-\u09ff]/u.test(value));
  line(ctx, x, y + 25, w, '#98bdd0');
}
function header(ctx: PdfContext, input: MedicalSlipPdfInput, logo: Image, receipt: boolean) {
  const bn = input.language === 'bn', L = labels[input.language], width = PAGE.width - 64;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, PAGE.width, PAGE.height); ctx.textBaseline = 'alphabetic';
  box(ctx, 0, 0, PAGE.width, 7, gradient(ctx, 0, 0, PAGE.width, 0, C.navy, C.cyan), 0);
  box(ctx, 32, 28, width, 80, '#dceaf2', 12);
  const fill = ctx.createLinearGradient(32, 24, PAGE.width - 32, 104);fill.addColorStop(0,'#083c87');fill.addColorStop(.72,'#096cde');fill.addColorStop(1,'#20a7e4');
  box(ctx, 32, 24, width, 80, fill, 12);
  ctx.save();ctx.beginPath();ctx.roundRect(32,24,width,80,12);ctx.clip();ctx.fillStyle='#ffffff22';ctx.beginPath();ctx.ellipse(PAGE.width-55,20,95,62,-.25,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(74,64,27,0,Math.PI*2);ctx.fill();
  if(input.company.nameEn.toUpperCase()==='AL ISLAH INTERNATIONAL') {ctx.save();ctx.beginPath();ctx.arc(74,64,26,0,Math.PI*2);ctx.clip();ctx.drawImage(logo,49,39,50,50);ctx.restore();}
  else write(ctx,input.company.nameEn.slice(0,1).toUpperCase(),74,74,40,26,C.navy,true,false,20,'center');
  const companyName=bn?input.company.nameBn:input.company.nameEn.toUpperCase();
  const rlNumber=input.company.rl.replace(/^(?:RL|আরএল)\s*[-:]?\s*/iu,'');
  const rl=bn?`- আরএল-${rlNumber.replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[Number(d)])}`:`- RL-${rlNumber}`;
  font(ctx,9.9,false,bn);const rlWidth=ctx.measureText(rl).width;
  const nameSize=fitted(ctx,companyName,PAGE.width-112-32-rlWidth-9,bn?23:19.8,11,true,bn),nameWidth=ctx.measureText(companyName).width;
  write(ctx,companyName,112,70,nameWidth+1,nameSize,'#ffffff',true,bn,11);
  write(ctx,rl,112+nameWidth+7,70,rlWidth+1,9.9,'#d9efff',false,bn);
  write(ctx,receipt?L.receiptTitle:L.title,32,157,width,bn?29:27,C.navy,true,bn,21);
  field(ctx,receipt?L.receiptReference:L.reference,(input.document.displayReference ?? input.document.reference).toUpperCase(),38,205,260,bn,9.5);
  field(ctx,L.date,dateLabel(input.document.issuedAt,bn),326,205,PAGE.width-364,bn,10);
}
function passenger(ctx: PdfContext, input: MedicalSlipPdfInput, photo: Image | null) {
  const bn = input.language === 'bn', L = labels[input.language], p = input.passenger;
  box(ctx, 32, 274, PAGE.width - 64, 225, '#e6eef3', 17);
  box(ctx, 32, 270, PAGE.width - 64, 225, '#ffffff', 17, C.line);
  box(ctx, 48, 286, 5, 17, C.teal, 2);
  write(ctx, L.details, 62, 297, 360, bn ? 13.5 : 11, C.teal, true, bn);
  const photoX = PAGE.width - 158;
  box(ctx, photoX - 5, 314, 111, 139, '#e6f4fc', 12, '#8cc9e4');
  box(ctx, photoX, 319, 101, 117, '#ffffff', 9);
  if (photo) {
    const scale = Math.min(87 / photo.width, 103 / photo.height), w = photo.width * scale, h = photo.height * scale;
    ctx.drawImage(photo, photoX + (101 - w) / 2, 326 + (103 - h) / 2, w, h);
  } else {
    ctx.fillStyle = '#d3e4ed'; ctx.beginPath(); ctx.arc(photoX + 50.5, 359, 17, 0, Math.PI * 2); ctx.fill();
    box(ctx, photoX + 25, 382, 51, 33, '#d3e4ed', 15);
    write(ctx, L.missingPhoto, photoX + 50.5, 428, 90, bn ? 8 : 6.5, C.muted, false, bn, 5, 'center');
  }
  write(ctx, L.photo, photoX + 50.5, 447, 102, bn ? 8.8 : 7.3, C.muted, false, bn, 6, 'center');
  const left = 50, infoWidth = photoX - left - 22, gap = 22, colWidth = (infoWidth - gap) / 2;
  field(ctx, L.name, p.name.toUpperCase(), left, 326, infoWidth, bn, 12);
  field(ctx, L.passport, p.passportNo, left, 374, colWidth, bn);
  field(ctx, L.dob, p.dob ? dateLabel(`${p.dob}T00:00:00Z`, false, 'UTC') : '-', left + colWidth + gap, 374, colWidth, bn, 11);
  const sex = p.sex?.toUpperCase();
  field(ctx, L.sex, sex === 'M' ? 'MALE' : sex === 'F' ? 'FEMALE' : sex ?? '-', left, 426, colWidth, bn);
  field(ctx, L.nationality, p.nationality?.toUpperCase() ?? '-', left + colWidth + gap, 426, colWidth, bn, 11);
}
function clinic(ctx: PdfContext, input: MedicalSlipPdfInput) {
  const bn = input.language === 'bn', L = labels[input.language], c = input.clinic, width = PAGE.width - 64;
  box(ctx, 32, 522, width, 208, '#e5eff4', 17);
  box(ctx, 32, 518, width, 208, gradient(ctx, 32, 518, width, 208, '#e8f3ff', '#e2f8fa'), 17, '#afd1ee');
  const badgeX = PAGE.width - 179, textWidth = badgeX - 51 - 14;
  write(ctx, L.center, 51, 543, textWidth, bn ? 11.8 : 9.3, C.teal, true, bn);
  write(ctx, bn ? c.nameBn : c.nameEn.toUpperCase(), 51, 575, textWidth, bn ? 23 : 19, C.navy, true, bn, 11.5);
  const address = wrapped(ctx, bn ? c.addressBn : c.addressEn.toUpperCase(), textWidth, bn ? 11.8 : 9.1, bn, 4);
  address.lines.forEach((value, index) => write(ctx, value, 52, 610 + index * 16, textWidth, address.size, C.ink, false, bn, 8));
  box(ctx, badgeX, 548, 128, 128, '#d2e5f1', 17);
  box(ctx, badgeX, 544, 128, 128, gradient(ctx, badgeX, 544, 128, 128, '#137acb', C.navy), 17);
  write(ctx, L.code, badgeX + 64, 570, 112, bn ? 10.8 : 8.2, '#d7efff', true, bn, 7, 'center');
  write(ctx, c.code.toUpperCase(), badgeX + 64, 627, 108, 39, '#ffffff', true, false, 17, 'center');
  box(ctx, badgeX + 15, 648, 98, 3, '#43d3ec', 2);
  const landmark = bn ? c.landmarkBn : c.landmarkEn;
  if (landmark) { line(ctx, 51, 685, width - 38); box(ctx, 51, 697, 4, 13, '#0b6dd1', 2); write(ctx, bn ? landmark : landmark.toUpperCase(), 64, 707, width - 65, bn ? 12.5 : 10, C.navy, true, bn); }
}
function footer(ctx: PdfContext, language: 'bn' | 'en', receipt: boolean) {
  const bn = language === 'bn', L = labels[language];
  write(ctx, receipt ? L.receiptNote : L.note, 34, 757, PAGE.width - 68, bn ? 9.4 : 7.7, receipt ? C.teal : C.red, true, bn, bn ? 8 : 7);
  line(ctx, PAGE.width - 175, 773, 142, '#8eafbf');
  write(ctx, L.signature, PAGE.width - 173, 791, 140, bn ? 8.8 : 7.8, C.muted, false, bn);
  box(ctx, 32, 818, PAGE.width - 64, 4, gradient(ctx, 32, 818, PAGE.width - 64, 0, C.navy, C.cyan), 2);
}
const RECEIPT_PAGE = { width: 297.638, height: 297.638 };

/** Compact square receipt; confirmed amount only, with no inferred charges or copied signature. */
function moneyReceipt(ctx: PdfContext, input: MedicalPaymentReceiptPdfInput, logo: Image, service: 'medical' | 'takamol' = 'medical') {
  // Receipts are English-only by user instruction; medical slips retain their selected language.
  const bn = false, r = input.receipt, p = input.passenger;
  const W = RECEIPT_PAGE.width, H = RECEIPT_PAGE.height, margin = 20, right = W - margin, width = W - margin * 2;
  const green = '#103f88', ink = '#183745', muted = '#546c79', border = '#c7ddec';
  const label = (en: string, bangla: string) => bn ? bangla : en;
  const put = (value: string, x: number, y: number, w: number, size = 9, bold = false, color = ink, align: CanvasTextAlign = 'left') => {
    let fits = false;
    for (let current = size; current >= 7; current -= .25) {
      ctx.font = `normal ${current}px "${bold ? 'Receipt Master Bold' : 'Receipt Master Regular'}"`;
      if (ctx.measureText(value).width <= w) { fits = true; break; }
    }
    if (!fits) fail('MEDICAL_PDF_TEXT_TOO_LONG');
    ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(value, x, y); ctx.textAlign = 'left';
  };
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'alphabetic';
  const blue = '#103f88', pale = '#eaf4ff';
  box(ctx, margin, 5, width, 49, gradient(ctx, margin, 5, width, 49, '#083c87', '#20a7e4'), 8);
  ctx.save(); ctx.beginPath(); ctx.roundRect(margin, 5, width, 49, 8); ctx.clip();
  ctx.fillStyle = '#ffffff18'; ctx.beginPath(); ctx.ellipse(right - 10, 5, 56, 32, -.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(margin + 24, 29.5, 16, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(margin + 24, 29.5, 15, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(logo, margin + 9, 14.5, 30, 30); ctx.restore();
  put(input.company.nameEn.toUpperCase(), margin + 47, 33, width - 96, 11.3, true, '#ffffff');
  const companyTextWidth = ctx.measureText(input.company.nameEn.toUpperCase()).width;
  put('RL-' + input.company.rl.replace(/^RL[- :]*/i, ''), margin + 47 + companyTextWidth + 6, 33, 34, 8.2, false, '#d9efff');
  put(service === 'medical' ? 'MEDICAL PAYMENT RECEIPT' : 'TAKAMUL PAYMENT RECEIPT', margin, 74, width, 15, true, blue);

  // Two balanced metadata cells use the same padding and baseline grid.
  const leftCellWidth = width * .64 - 4, rightCellX = margin + width * .64 + 4;
  box(ctx, margin, 85, leftCellWidth, 33, '#f3f7fb', 6);
  box(ctx, rightCellX, 85, right - rightCellX, 33, '#f3f7fb', 6);
  put('RECEIPT NO.', margin + 9, 97, leftCellWidth - 18, 7.8, false, muted);
  put((input.document.displayReference ?? input.document.reference).toUpperCase(), margin + 9, 111, leftCellWidth - 18, 9.7, true);
  put('DATE', rightCellX + 9, 97, right - rightCellX - 18, 7.8, false, muted);
  put(dateLabel(r.completedAt, false), rightCellX + 9, 111, right - rightCellX - 18, 9.2, true);

  box(ctx, margin, 127, width, 65, '#ffffff', 8, '#d7e5f2');
  box(ctx, margin + 9, 132, 2, 8, '#0b6dd1', 1);
  const inset = margin + 10, secondCol = margin + width * .59;
  put('PASSENGER', inset + 7, 139, width - 27, 8, false, muted);
  put(p.name.toUpperCase(), inset, 156, width - 20, 12, true);
  line(ctx, inset, 163, width - 20, '#edf2f7');
  put('PASSPORT NO.', inset, 174, width * .54, 7.8, false, muted);
  put(p.passportNo, inset, 186, width * .54, 9.8, true);
  put(service === 'medical' ? 'MEDICAL CODE' : 'SERVICE', secondCol, 174, width * .41 - 10, 7.8, false, muted);
  put(input.clinic.code.toUpperCase(), secondCol, 186, width * .41 - 10, 9.8, true);

  box(ctx, margin, 202, width, 46, gradient(ctx, margin, 202, width, 46, '#e9f3ff', '#edfafd'), 8, '#bedaf3');
  put(service === 'medical' ? 'MEDICAL FEE & SERVICE CHARGE' : 'TAKAMUL FEE', margin + 11, 216, width - 22, 9, true, blue);
  const amount = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(r.amountMinor / 100);
  put(`BDT ${amount}`, margin + 11, 240, width - 22, 22, true, blue);

  box(ctx, margin, 263, width, 22, '#fff7f7', 6);
  box(ctx, margin, 268, 2, 12, '#efb4b4', 1);
  put(service === 'medical' ? 'নোটঃ মেডিকেল ফি ও সার্ভিস চার্জ অফেরতযোগ্য' : 'পেমেন্ট গ্রহণ করা হয়েছে', margin + 9, 277, width - 18, 9.4, false, '#ce7777');
  box(ctx, margin, H - 2, width, 1, '#16bbdc', 0);
}

async function render(input: MedicalPaymentDocumentData, receipt: boolean, service: 'medical' | 'takamol' = 'medical'): Promise<Buffer> {
  validate(service === 'takamol' ? { ...input, document: { ...input.document, displayReference: input.document.displayReference?.replace(/^TR-/, 'MR-') } } : input, receipt);
  const [logo, photo] = await Promise.all([assets(), passengerImage(input.passenger.photoBytes)]);
  const document = new PDFDocument({ title: receipt ? (service === 'medical' ? 'Medical payment receipt' : 'Takamul payment receipt') : 'Medical slip', creator: 'ProbashLink', producer: 'ProbashLink / Skia', encodingQuality: 101 });
  const page = receipt ? RECEIPT_PAGE : PAGE;
  const ctx = document.beginPage(page.width, page.height) as PdfContext;
  try {
    if (receipt) moneyReceipt(ctx, input as MedicalPaymentReceiptPdfInput, logo, service);
    else { header(ctx, input, logo, false); passenger(ctx, input, photo); clinic(ctx, input); footer(ctx, input.language, false); }
  } catch (error) { document.endPage(); document.close(); throw error; }
  document.endPage(); const bytes = document.close();
  if (bytes.subarray(0, 5).toString() !== '%PDF-' || bytes.length > 3 * 1024 * 1024) fail('MEDICAL_PDF_UNAVAILABLE');
  return bytes;
}

/** No payment data, network request, mutable record, notification or booking is used by this renderer. */
export async function generateMedicalSlipPdf(input: MedicalSlipPdfInput): Promise<Buffer> { return render(input, false); }
/** Completion is checked again here; it does not replace the Master authorization gate in the loader. */
export async function generateMedicalPaymentReceiptPdf(input: MedicalPaymentReceiptPdfInput): Promise<Buffer> { return render(input, true); }

export type TakamolPaymentReceiptPdfInput = Pick<MedicalPaymentReceiptPdfInput, 'language' | 'company' | 'passenger' | 'document' | 'receipt'>;

/** Uses the approved medical layout. Caller must load an authorized, confirmed payment. */
export async function generateTakamolPaymentReceiptPdf(input: TakamolPaymentReceiptPdfInput): Promise<Buffer> {
  if (!keys(input, ['language', 'company', 'passenger', 'document', 'receipt']) ||
      !record(input.document) || !/^TR-[0-9]{1,12}$/.test(input.document.displayReference ?? '')) {
    fail('TAKAMOL_RECEIPT_INVALID_REFERENCE');
  }
  return render({ ...input, clinic: { nameEn: 'TAKAMUL', nameBn: 'তাকামুল', addressEn: 'TAKAMUL', addressBn: 'তাকামুল', code: 'TAKAMUL' } }, true, 'takamol');
}
