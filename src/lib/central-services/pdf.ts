import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GlobalFonts, PDFDocument, loadImage, type CanvasRenderingContext2D, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import {brandDimensions,brandPrintArtwork} from '../branding/brand-assets';
import type { CentralConfig, CentralOrderRecord } from './contracts';

export type MedicalReferralPdfInput = { order: CentralOrderRecord; config: CentralConfig; mode: 'draft' | 'issued' };
export class CentralPdfError extends Error {
  constructor(public readonly code: string) { super(code); }
}
const companies = ['alislah', 'thawabet', 'srp', 'mahmuda', 'ayman'];
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[1-5][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(v);
const textValue = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && v === v.trim() && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v);
const date = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v));
const fail = (code: string): never => { throw new CentralPdfError(code); };
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const record = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** This renderer accepts only an already authorized, server-loaded DTO; it is not an authorization endpoint. */
function validated(input: MedicalReferralPdfInput) {
  if (!record(input) || !record(input.order) || !record(input.config) || !['draft', 'issued'].includes(input.mode)) fail('INVALID_REFERRAL_INPUT');
  const { order, config, mode } = input;
  if (!uuid(order.id) || !companies.includes(order.company) || config.company !== order.company || order.service !== 'medical' ||
      order.reference !== `CENTRAL-${order.company.toUpperCase()}-${order.id}` || !positive(order.revision) || !date(order.createdAt) ||
      !textValue(order.candidateName, 160) || !/^[A-Z0-9-]{4,24}$/.test(order.passportNo) || !textValue(config.officeName, 160) ||
      (config.contact !== null && !textValue(config.contact, 160)) || typeof config.featureEnabled !== 'boolean') fail('INVALID_REFERRAL_INPUT');
  if (!record(order.fee) || !record(order.work) || !Array.isArray(order.documents) || typeof order.work.held !== 'boolean') fail('INVALID_REFERRAL_INPUT');
  if (order.work.held) fail('MASTER_HOLD');
  if (order.fee.state === 'refunded') fail('PAYMENT_REFUNDED');
  if (order.fee.state === 'rejected') fail('FEE_REJECTED');
  if (!['submitted', 'approved'].includes(order.fee.state)) fail('MEDICAL_FEE_SUBMISSION_REQUIRED');
  if (!['pending', 'manual'].includes(String(order.fee.method)) || !textValue(order.fee.reference, 160) || order.fee.currency !== 'BDT' ||
      !(order.fee.amountMinor === null || positive(order.fee.amountMinor))) fail('INVALID_REFERRAL_PAYMENT');
  if (order.fee.state === 'approved' && (!positive(order.fee.amountMinor) || !uuid(order.fee.rateVersion) || !date(order.fee.approvedAt) ||
      !uuid(order.fee.approvedBy) || !textValue(order.fee.evidenceReference, 500))) fail('INVALID_REFERRAL_PAYMENT');
  const copies = order.documents.filter(d => record(d) && d.kind === 'passport_copy');
  if (copies.length !== 1 || !uuid(copies[0].id) || !['application/pdf', 'image/jpeg', 'image/png'].includes(copies[0].mime) ||
      !positive(copies[0].size) || copies[0].size > 4 * 1024 * 1024 || !/^[a-f\d]{64}$/.test(copies[0].sha256) || !date(copies[0].createdAt)) fail('PASSPORT_COPY_REQUIRED');
  if (config.clinic !== null && (!record(config.clinic) || !textValue(config.clinic.name, 200) || !textValue(config.clinic.address, 500) ||
      !textValue(config.clinic.reportingInstructions, 500) || (config.clinic.contact !== undefined && !textValue(config.clinic.contact, 160)))) fail('INVALID_MEDICAL_CLINIC_CONFIGURATION');
  if (mode === 'issued' && (!config.clinic || !config.contact)) fail('MEDICAL_CLINIC_SETUP_REQUIRED');
  if (mode === 'issued' && !config.featureEnabled) fail('CENTRAL_SERVICES_DISABLED');
  return { order, config, mode };
}

const FAMILY = 'Central Noto Bengali';
let fontReady: Promise<void> | undefined;
function loadFont() {
  if (!fontReady) fontReady = readFile(join(process.cwd(), 'src/lib/central-services/fonts/NotoSansBengali.ttf'))
    .then(bytes => { if (!GlobalFonts.register(bytes, FAMILY)) fail('REFERRAL_FONT_UNAVAILABLE'); })
    .catch(error => { fontReady = undefined; throw error instanceof CentralPdfError ? error : new CentralPdfError('REFERRAL_FONT_UNAVAILABLE'); });
  return fontReady;
}
const PAGE = { width: 595.276, height: 841.89, margin: 34 };
const color = { navy: '#142c40', teal: '#096b68', muted: '#52636d', line: '#ccd7dc', light: '#f4f7f8', amber: '#805307', warning: '#fff6e4' };
const graphemes = new Intl.Segmenter('bn', { granularity: 'grapheme' });
function font(ctx: CanvasRenderingContext2D, size: number, bold = false) { ctx.font = `${bold ? 'bold' : 'normal'} ${size}px "${FAMILY}"`; }
function wrap(ctx: CanvasRenderingContext2D, value: string, width: number, size: number, bold = false): string[] {
  font(ctx, size, bold);
  const lines: string[] = []; let current = '';
  for (const word of value.split(/ +/u)) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= width) { current = next; continue; }
    if (current) { lines.push(current); current = ''; }
    if (ctx.measureText(word).width <= width) { current = word; continue; }
    for (const { segment } of graphemes.segment(word)) {
      if (ctx.measureText(current + segment).width > width && current) { lines.push(current); current = ''; }
      if (ctx.measureText(segment).width > width) fail('REFERRAL_TEXT_TOO_LONG');
      current += segment;
    }
  }
  if (current) lines.push(current);
  return lines;
}
type Paragraph = { text: string; size: number; bold?: boolean; color?: string; gap?: number };
type Card = { title: string; paragraphs: Paragraph[] };
type PdfContext = CanvasRenderingContext2D & Pick<SKRSContext2D, 'drawImage'>;
function cards(input: MedicalReferralPdfInput, size: number): Card[] {
  const { order, config, mode } = input;
  const clinic = config.clinic;
  const pending = order.fee.state !== 'approved';
  const amount = order.fee.amountMinor === null ? 'ফি নির্ধারণ বাকি' : `${new Intl.NumberFormat('bn-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(order.fee.amountMinor / 100)} টাকা`;
  return [
    { title: '০১  যাত্রী ও অফিসের তথ্য', paragraphs: [
      { text: `যাত্রীর নাম: ${order.candidateName}`, size: size + 1.2, bold: true },
      { text: `পাসপোর্ট নম্বর: ${order.passportNo}`, size },
      { text: `আবেদনকারী অফিস: ${config.officeName}`, size },
    ] },
    { title: '০২  মেডিক্যাল সেন্টার ও উপস্থিতির নির্দেশনা', paragraphs: [
      { text: `সেন্টার: ${clinic?.name ?? '[মেডিক্যাল সেন্টারের নাম]'}`, size, bold: true },
      { text: `ঠিকানা: ${clinic?.address ?? '[মেডিক্যাল সেন্টারের ঠিকানা]'}`, size },
      { text: `রিপোর্টিং নির্দেশনা: ${clinic?.reportingInstructions ?? '[অফিস কর্তৃক নিশ্চিত সময় / রিপোর্টিং নির্দেশনা]'}`, size },
      ...(clinic?.contact ? [{ text: `সেন্টারের যোগাযোগ: ${clinic.contact}`, size }] : []),
      { text: mode === 'draft' ? 'অবস্থা: খসড়া - বাস্তব রেফারেল হিসেবে ব্যবহারযোগ্য নয়।' : 'অবস্থা: অফিসের রেফারেল; সেন্টারের বুকিং বা পরীক্ষার ফলাফলের নিশ্চয়তা নয়।', size: size - .3, color: color.amber },
    ] },
    { title: '০৩  পেমেন্টের অবস্থা', paragraphs: [
      { text: pending ? 'পেমেন্টের তথ্য জমা - যাচাই বাকি / Pending' : 'মাস্টার কর্তৃক ফি যাচাইকৃত', size: size + .8, bold: true },
      { text: `প্রযোজ্য ফি: ${amount}`, size },
      { text: pending ? 'এটি টাকা প্রাপ্তির স্বীকৃতি বা Paid রসিদ নয়।' : 'যাচাইকৃত ফি পরীক্ষার ফলাফল বা সেন্টারের বুকিং নিশ্চিত করে না।', size: size - .3, color: color.muted },
    ] },
    { title: 'যাত্রীর জন্য প্রয়োজনীয় নির্দেশনা', paragraphs: [
      { text: '১. মূল পাসপোর্ট, প্রয়োজনীয় কপি এবং এই প্রিন্ট করা স্লিপ সঙ্গে আনুন।', size },
      { text: '২. অফিস থেকে কেন্দ্র ও রিপোর্টিং নির্দেশনা নিশ্চিত করে মেডিক্যালে যান।', size },
      { text: `অফিসের যোগাযোগ: ${config.contact ?? '[অফিসের যোগাযোগ নম্বর]'}`, size },
    ] },
  ];
}
function layout(ctx: CanvasRenderingContext2D, input: MedicalReferralPdfInput) {
  const width = PAGE.width - 2 * PAGE.margin;
  for (const size of [11.3, 10.7, 10, 9.3, 8.7]) {
    const sections = cards(input, size).map(card => {
      const titleLines = wrap(ctx, card.title, width - 28, size + 2.4, true);
      const paragraphs = card.paragraphs.map(p => ({ ...p, lines: wrap(ctx, p.text, width - 28, p.size, p.bold) }));
      const height = 16 + titleLines.length * (size + 7) + 9 + paragraphs.reduce((sum, p) => sum + p.lines.length * (p.size + 5) + (p.gap ?? 5), 0) + 8;
      return { titleLines, paragraphs, height };
    });
    const headerEnd = 175;
    const bottom = headerEnd + sections.reduce((sum, card) => sum + card.height + 12, 0);
    if (bottom <= 774) return { sections, size, headerEnd };
  }
  return fail('REFERRAL_TEXT_TOO_LONG');
}
function roundedBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, stroke = color.line) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = .7; ctx.stroke();
}
function paint(ctx: PdfContext, input: MedicalReferralPdfInput, logo: Image | null) {
  const { order, mode } = input;
  const { sections, size, headerEnd } = layout(ctx, input);
  const x = PAGE.margin, w = PAGE.width - 2 * x;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, PAGE.width, PAGE.height);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  roundedBox(ctx, x, 26, w, 30, mode === 'draft' ? color.warning : color.light);
  font(ctx, 13, true); ctx.fillStyle = mode === 'draft' ? color.amber : color.teal;
  ctx.fillText(mode === 'draft' ? 'খসড়া - চূড়ান্ত নয়' : 'অফিসের মেডিক্যাল রেফারেল', x + 13, 47);
  font(ctx, 25, true); ctx.fillStyle = color.navy; ctx.fillText('মেডিক্যাল রেফারেল স্লিপ', x, 94);
  font(ctx, 11); ctx.fillStyle = color.muted; ctx.fillText('অফিসের মাধ্যমে মেডিক্যাল পরীক্ষা সমন্বয়ের জন্য', x + 1, 116);
  roundedBox(ctx, x, 130, w, 33, color.light);
  font(ctx, 8.9); ctx.fillStyle = color.navy; ctx.fillText(order.reference, x + 12, 151);
  let y = headerEnd;
  for (const card of sections) {
    roundedBox(ctx, x, y, w, card.height, '#ffffff');
    let baseline = y + 21;
    font(ctx, size + 2.4, true); ctx.fillStyle = color.teal;
    for (const line of card.titleLines) { ctx.fillText(line, x + 14, baseline); baseline += size + 7; }
    baseline += 8;
    for (const p of card.paragraphs) {
      font(ctx, p.size, p.bold); ctx.fillStyle = p.color ?? color.navy;
      for (const line of p.lines) { ctx.fillText(line, x + 14, baseline); baseline += p.size + 5; }
      baseline += p.gap ?? 5;
    }
    y += card.height + 12;
  }
  ctx.strokeStyle = color.line; ctx.lineWidth = .65; ctx.beginPath(); ctx.moveTo(x, 786); ctx.lineTo(x + w, 786); ctx.stroke();
  font(ctx, 9.3); ctx.fillStyle = mode === 'draft' ? color.amber : color.muted;
  ctx.fillText(mode === 'draft' ? 'এই খসড়া দিয়ে বাস্তব বুকিং বা মেডিক্যালে উপস্থিত হওয়া যাবে না।' : 'এই স্লিপ মেডিক্যাল ফলাফল, Paid রসিদ বা সেন্টারের নিশ্চিত বুকিং নয়।', x, 804);
  font(ctx, 8.5); ctx.fillStyle = color.muted;
  const applicationDate = new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(order.createdAt));
  ctx.fillText(`আবেদনের তারিখ: ${applicationDate}  |  সংস্করণ: ${order.revision}`, x, 822);
  const logoWidth = 92;
  if (logo) ctx.drawImage(logo, x + w - logoWidth, 810, logoWidth, logoWidth * brandDimensions.height / brandDimensions.width);
}

/** No external request, booking, payment, notification or mutable order edit is performed. */
export async function generateMedicalReferralPdf(input: MedicalReferralPdfInput): Promise<Buffer> {
  const checked = validated(input);
  const [, logo] = await Promise.all([
    loadFont(),
    readFile(join(process.cwd(), 'public', brandPrintArtwork.slice(1))).then(bytes => loadImage(bytes)).catch(() => null),
  ]);
  const document = new PDFDocument({ title: checked.mode === 'draft' ? 'Medical referral - draft' : 'Office medical referral', creator: 'Central Services', producer: 'Central Services / Skia', encodingQuality: 101 });
  const ctx = document.beginPage(PAGE.width, PAGE.height) as PdfContext;
  try { paint(ctx, checked, logo); } catch (error) { document.endPage(); document.close(); throw error; }
  document.endPage();
  const bytes = document.close();
  if (bytes.subarray(0, 5).toString() !== '%PDF-' || bytes.length > 2 * 1024 * 1024) fail('REFERRAL_PDF_UNAVAILABLE');
  return bytes;
}
