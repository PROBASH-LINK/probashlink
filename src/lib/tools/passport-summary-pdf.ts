import {companies,type CompanyId} from '../companies/catalog';
import {passportLookupEndpoint,type PassportLookup} from './passport';
import { passportSummarySections, validateWafidVerification, type WafidVerificationInput } from './passport-summary-model';

/** Build the visible, source-labelled summary. No source certificates, seals or signatures are copied. */
export function createPassportSummaryElement(lookup: PassportLookup, input: WafidVerificationInput, now = new Date()): HTMLElement {
  const verification = validateWafidVerification(lookup, input, now);
  const page = document.createElement('article');
  page.lang = 'en';
  page.style.cssText = 'box-sizing:border-box;width:794px;min-height:1123px;padding:44px 46px;background:#fff;color:#172b3a;font-family:var(--font-project-sans);font-size:13px;line-height:1.45;';
  const add = (parent: HTMLElement, tag: string, content: string, css: string) => {
    const node = document.createElement(tag);
    node.textContent = content;
    node.style.cssText = css;
    parent.appendChild(node);
    return node;
  };
  add(page, 'div', companies[lookup.company??'alislah'].name, 'font-size:15px;font-weight:700;letter-spacing:2px;color:#157d75;margin-bottom:10px');
  add(page, 'p', 'FOR CLINICIAN REVIEW - GENERATED UNSIGNED', 'font-size:10px;font-weight:700;letter-spacing:1px;color:#536674;margin:0 0 9px');
  add(page, 'h1', 'Medical status summary', 'font-size:30px;line-height:1.2;margin:0 0 8px;font-weight:700');
  add(page, 'p', 'Internal summary - not a medical fitness certificate', 'margin:0 0 20px;color:#536674;font-size:13px');
  add(page, 'div', `Passport ${lookup.passport.passportNumber}  |  Workspace record #${lookup.passport.id}`, 'border-top:3px solid #157d75;padding-top:12px;margin-bottom:20px;font-weight:700');
  for (const section of passportSummarySections(lookup, verification)) {
    const block = add(page, 'section', '', 'margin-bottom:20px;break-inside:avoid');
    add(block, 'h2', section.title, 'font-size:15px;margin:0 0 3px;font-weight:700;color:#135b57');
    add(block, 'p', section.source, 'font-size:10px;color:#536674;margin:0 0 8px');
    for (const [label, value] of section.rows) {
      const row = add(block, 'div', '', 'display:flex;gap:16px;border-bottom:1px solid #e6edee;padding:7px 0;align-items:flex-start');
      add(row, 'span', label, 'flex:0 0 188px;color:#536674;font-size:12px');
      add(row, 'strong', value, 'min-width:0;flex:1;font-weight:600;overflow-wrap:anywhere');
    }
  }
  const footer = add(page, 'footer', '', 'border:1px solid #d7e7e5;border-radius:8px;padding:12px 14px;background:#f4f9f8;font-size:10px;color:#455e68;');
  add(footer, 'p', 'The Wafid fields were manually checked and entered by the workspace user. This tool has not independently verified them. Blank fields mean not recorded; no laboratory results or medical certification are inferred.', 'margin:0 0 7px');
  add(footer, 'p', 'Use the original report issued by the medical center or Wafid for official purposes. This summary does not replace it.', 'margin:0 0 7px');
  add(footer, 'p', verification.sourceUrl, 'margin:0 0 7px;color:#157d75');
  const formatted = (stamp: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(stamp));
  add(footer, 'p', `Workspace retrieved: ${formatted(lookup.checkedAt)} | User check entered: ${formatted(verification.checkedAt)} (Dhaka)`, 'margin:0');
  if (verification.expiresOn && verification.expiresOn < new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)) {
    add(page, 'p', 'The entered report expiry date has passed. This summary does not establish current medical fitness.', 'color:#9b3428;font-size:11px;font-weight:700;margin:12px 0 0');
  }
  const review = add(page, 'section', '', 'break-inside:avoid');
  review.dataset.pageBreakBefore = 'always';
  add(review, 'p', 'TO BE COMPLETED BY THE REVIEWING CLINICIAN', 'font-size:10px;font-weight:700;letter-spacing:1px;color:#536674;margin:0 0 8px');
  add(review, 'h2', 'Clinician review', 'font-size:25px;line-height:1.2;margin:0 0 10px;font-weight:700;color:#135b57');
  add(review, 'p', 'Please review the applicant details and the original medical report(s). Record any findings or corrections below before signing and stamping this worksheet.', 'font-size:12px;color:#536674;margin:0 0 18px');
  const identity = add(review, 'div', '', 'border:1px solid #d7e7e5;border-radius:8px;padding:12px 14px;margin-bottom:20px;overflow-wrap:anywhere');
  add(identity, 'p', `Applicant: ${lookup.passport.name}`, 'font-size:13px;font-weight:700;margin:0 0 6px');
  add(identity, 'p', `Passport: ${lookup.passport.passportNumber} | Workspace record #${lookup.passport.id}`, 'font-size:12px;margin:0');
  const blank = (parent: HTMLElement, label: string, height = 36) => {
    const field = add(parent, 'div', '', 'min-width:0;margin-bottom:16px');
    add(field, 'span', label, 'font-size:11px;color:#536674;display:block');
    add(field, 'div', '', `height:${height}px;border-bottom:1px solid #9aabb3`);
    return field;
  };
  const pair = add(review, 'div', '', 'display:grid;grid-template-columns:1fr 1fr;gap:24px');
  blank(pair, "Doctor's full name");
  blank(pair, 'Medical registration number / authority');
  blank(review, 'Clinic / hospital name and address');
  blank(review, 'Original report reference(s) reviewed');
  add(review, 'p', 'Clinical observations / corrections', 'font-size:11px;color:#536674;margin:0 0 6px');
  const notes = add(review, 'div', '', 'margin-bottom:18px');
  for (let line = 0; line < 3; line++) add(notes, 'div', '', 'height:31px;border-bottom:1px solid #d7e0e4');
  const signing = add(review, 'div', '', 'display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:0 0 17px');
  for (const label of ["Doctor's signature", "Doctor's / clinic stamp"]) {
    const box = add(signing, 'div', '', 'height:132px;border:1px solid #9aabb3;border-radius:5px;display:flex;align-items:flex-end;padding:10px;box-sizing:border-box');
    add(box, 'span', label, 'font-size:11px;color:#536674');
  }
  blank(review, 'Date of review (DD / MM / YYYY)', 29);
  add(review, 'p', "This copy was generated without a clinician's signature or stamp. The reviewing clinician completes the blank fields in person. This workspace worksheet is separate from any official medical certificate issued by Wafid or a medical center.", 'font-size:10px;line-height:1.5;color:#536674;margin:6px 0 0');
  return page;
}

/** Runs only after a user download click. Refreshes authorization and record before building a private local file. */
export async function generatePassportSummaryPdf({ lookup, verification, company='alislah', signal }: { lookup: PassportLookup; verification: WafidVerificationInput; company?:CompanyId; signal?:AbortSignal }): Promise<void> {
  validateWafidVerification(lookup, verification);
  if((lookup.company??'alislah')!==company)throw Error('PASSPORT_RECHECK_FAILED');
  const brand=companies[company].name;
  const response = await fetch(passportLookupEndpoint(company), { signal, method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passportNumber: lookup.passport.passportNumber }) });
  if (!response.ok) throw Error('PASSPORT_RECHECK_FAILED');
  const fresh = await response.json() as PassportLookup;
  if ((fresh.company??'alislah')!==company) throw Error('PASSPORT_RECHECK_FAILED');
  if (JSON.stringify(fresh.passport) !== JSON.stringify(lookup.passport)) throw Error('PASSPORT_RECORD_CHANGED');
  const [{ toPng, getFontEmbedCSS }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  const page = createPassportSummaryElement(fresh, verification);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  try {
    await document.fonts.ready;
    const pages: HTMLElement[] = [];
    const newPage = () => {
      const sheet = page.cloneNode(false) as HTMLElement;
      sheet.style.height = '1123px'; sheet.style.position = 'relative';
      if (pages.length) {
        const heading = document.createElement('p');
        heading.textContent = `${brand} | For clinician review - generated unsigned | ${fresh.passport.passportNumber}`;
        heading.style.cssText = 'font-size:12px;color:#157d75;font-weight:700;border-bottom:2px solid #157d75;padding-bottom:12px;margin:0 0 22px';
        sheet.appendChild(heading);
      }
      pages.push(sheet); host.appendChild(sheet); return sheet;
    };
    let sheet = newPage();
    // Each bounded section stays together. CSS page-break rules cannot paginate a canvas image.
    for (const child of Array.from(page.children)) {
      const block = child.cloneNode(true) as HTMLElement;
      if (block.dataset.pageBreakBefore === 'always' && sheet.childElementCount) sheet = newPage();
      sheet.appendChild(block);
      const fits = () => block.getBoundingClientRect().bottom <= sheet.getBoundingClientRect().top + 1079;
      if (!fits()) {
        block.remove(); sheet = newPage(); sheet.appendChild(block);
        if (!fits()) throw Error('PDF_RENDER_FAILED');
      }
    }
    // SVG/canvas exports need embedded font files as well as the screen font.
    const fontEmbedCSS = await getFontEmbedCSS(host, { preferredFontFormat: 'woff2' });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (const [index, node] of pages.entries()) {
      const number = document.createElement('span');
      number.textContent = `${brand} summary | Generated unsigned for clinician review | ${index + 1} / ${pages.length}`;
      number.style.cssText = 'position:absolute;bottom:20px;left:46px;font-size:9px;color:#687981';
      node.appendChild(number);
      const dataUrl = await toPng(node, { pixelRatio: 2, width: 794, height: 1123, backgroundColor: '#ffffff', fontEmbedCSS, cacheBust: false });
      if (index) pdf.addPage();
      pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297);
    }
    pdf.setProperties({ title: `${brand} Medical Status Summary - For Clinician Review`, subject: 'Unsigned worksheet; clinician signature and stamp fields are blank', creator: `${brand} Management Workspace` });
    signal?.throwIfAborted();
    pdf.save(`${company==='alislah'?'AL-ISLAH':company.toUpperCase()}-summary-${fresh.passport.passportNumber}.pdf`);
  } finally { host.remove(); }
}
