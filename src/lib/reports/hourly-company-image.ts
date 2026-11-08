import type {HourlyAssignmentCompany} from './hourly-assignment';

export type HourlyCompanyImageInput = {
  company: HourlyAssignmentCompany;
  date: string;
  hour: number;
  asOf: string;
  language: 'bn' | 'en';
  sample: boolean;
};
export type HourlyCompanyPngFile = {blob: Blob; filename: string; page: number; pages: number};
type ImageRow = {name: string[]; hint: string[]; values: string[]; height: number};
const WIDTH = 1400, MARGIN = 64, SCALE = 1.5;
const MAX_HEIGHT = Math.floor(Math.min(8192 / SCALE, 16_000_000 / (WIDTH * SCALE * SCALE)));
const CONTENT = WIDTH - MARGIN * 2;
const COLUMNS = [560, 230, 240, 242];
const FAMILY = 'HourlyReportImage';
let fontReady: Promise<void> | undefined;

async function loadImageFont() {
  await document.fonts.ready;
  if (!fontReady) fontReady = (async () => {
    // Reuse the existing licensed app font without another network request.
    const {OKALA_LIST_FONT_BASE64} = await import('@/lib/okala-visa/group-list-image-font');
    const bytes = Uint8Array.from(atob(OKALA_LIST_FONT_BASE64), character => character.charCodeAt(0));
    document.fonts.add(await new FontFace(FAMILY, bytes).load());
  })().catch(error => {fontReady = undefined; throw error;});
  await fontReady;
}

function linesFor(context: CanvasRenderingContext2D, value: string, width: number): string[] {
  const text = value.trim().replace(/\s+/g, ' ') || '—';
  const lines: string[] = [];
  let line = '';
  const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'});
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width <= width) {line = next; continue;}
    if (line) {lines.push(line); line = '';}
    if (context.measureText(word).width <= width) {line = word; continue;}
    for (const {segment} of graphemes.segment(word)) {
      if (line && context.measureText(line + segment).width > width) {lines.push(line); line = '';}
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['—'];
}

export function hourlyCompanyImageFilename(input: HourlyCompanyImageInput, page = 1, pages = 1) {
  const company = input.company.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const hour = String(input.hour).padStart(2, '0');
  return `${company}-HOURLY-${input.date}-${hour}00-${input.language.toUpperCase()}${input.sample ? '-SAMPLE' : ''}${pages > 1 ? `-PART-${page}-OF-${pages}` : ''}.png`;
}

/** Exports the already displayed snapshot only. No fetch, upload, or business write. */
export async function createHourlyCompanyReportPng(input: HourlyCompanyImageInput): Promise<HourlyCompanyPngFile[]> {
  const {company, date, hour, asOf, language, sample} = input;
  const hourStart = Date.parse(`${date}T${String(hour).padStart(2, '0')}:00:00+06:00`);
  const observed = Date.parse(asOf);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(hour) || hour < 0 || hour > 23 ||
      !Number.isFinite(hourStart) || !Number.isFinite(observed) || observed < hourStart || !company.name.trim() || company.staff.length > 10_000) {
    throw Error('HOURLY_IMAGE_INVALID_SNAPSHOT');
  }
  const t = (bn: string, en: string) => language === 'bn' ? bn : en;
  const locale = language === 'bn' ? 'bn-BD' : 'en-GB';
  const number = (value: number | null | undefined) => value === null || value === undefined ? '—' : new Intl.NumberFormat(locale).format(value);
  const displayHour = (value: number) => number(value).padStart(2, language === 'bn' ? '০' : '0');
  const period = `${displayHour(hour)}:০০ – ${displayHour(hour + 1)}:০০`.replaceAll('০০', language === 'bn' ? '০০' : '00');
  const dateLabel = new Intl.DateTimeFormat(locale, {timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', year: 'numeric'}).format(new Date(hourStart));
  const currentHour = observed < hourStart + 3_600_000;
  const incomplete = [company.coverage.chatAssignments, company.coverage.replies, company.coverage.unanswered].some(value => value !== 'complete') ||
    company.staff.some(staff => {const row = staff.hours.find(item => item.hour === hour); return !row || row.staffReplies === null || row.unansweredChats === null;});
  const warnings = [
    ...(sample ? [t('নমুনা প্রিভিউ · কাল্পনিক সংখ্যা, আসল কোম্পানির রিপোর্ট নয়।', 'SAMPLE PREVIEW · Fictional figures, not actual company results.')] : []),
    ...(currentHour ? [t('চলতি ঘণ্টা · এখন পর্যন্ত পাওয়া হিসাব; ঘণ্টাটি এখনো শেষ হয়নি।', 'CURRENT HOUR · Figures so far; this hour is not complete.')] : []),
    ...(incomplete ? [t('আংশিক বা অসম্পূর্ণ ইতিহাস · কিছু হিসাব পাওয়া যায়নি। “—” মানে তথ্য অজানা, শূন্য নয়।', 'PARTIAL OR INCOMPLETE HISTORY · Some figures are unavailable. “—” means unknown, not zero.')] : []),
  ];
  await loadImageFont();
  const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  if (!context) throw Error('HOURLY_IMAGE_RENDER_FAILED');
  const font = (size: number, bold = false) => {context.font = `${bold ? '700' : '400'} ${size}px ${FAMILY}`;};
  font(39, true);
  const companyLines = linesFor(context, company.name, CONTENT);
  const titleTop = 79, reportTop = titleTop + companyLines.length * 50 + 7;
  const metadataTop = reportTop + 53;
  font(19);
  const warningLines = warnings.flatMap(warning => linesFor(context, warning, CONTENT - 40));
  const warningHeight = warningLines.length ? warningLines.length * 29 + 28 : 0;
  const warningTop = metadataTop + 104;
  const tableTop = warningTop + warningHeight + 24;
  const headers = [t('স্টাফ', 'Staff'), t('চ্যাট বরাদ্দ', 'Chat assignments'), t('স্টাফের উত্তর', 'Staff replies'), t('উত্তর বাকি', 'Awaiting staff reply')];
  font(19, true);
  const headerLines = headers.map((value, index) => linesFor(context, value, COLUMNS[index] - 34));
  const headerHeight = Math.max(70, Math.max(...headerLines.map(lines => lines.length)) * 28 + 26);
  const rows: ImageRow[] = company.staff.map(staff => {
    const unresolved = staff.key === 'reply-sender-unresolved';
    const name = unresolved ? t('উত্তরের প্রেরক শনাক্ত হয়নি', 'Unresolved reply sender') : staff.name;
    const hint = unresolved ? t('কোনো স্টাফের নামে যোগ করা হয়নি', 'Not attributed to a staff member') : !staff.active ? t('নিষ্ক্রিয় বা সংরক্ষিত পরিচয়', 'Inactive or historical identity') : '';
    font(22, true); const nameLines = linesFor(context, name, COLUMNS[0] - 36);
    font(16); const hintLines = hint ? linesFor(context, hint, COLUMNS[0] - 36) : [];
    const bucket = staff.hours.find(value => value.hour === hour);
    const values = [
      number(company.coverage.chatAssignments === 'unavailable' ? null : bucket?.chatAssignments),
      number(company.coverage.replies === 'unavailable' ? null : bucket?.staffReplies),
      number(company.coverage.unanswered === 'unavailable' ? null : bucket?.unansweredChats),
    ];
    return {name: nameLines, hint: hintLines, values, height: Math.max(76, nameLines.length * 31 + hintLines.length * 23 + 28)};
  });
  const footerHeight = 78;
  const available = MAX_HEIGHT - tableTop - headerHeight - footerHeight;
  if (available < 100 || rows.some(row => row.height > available)) throw Error('HOURLY_IMAGE_ROW_TOO_LARGE');
  const pages: ImageRow[][] = []; let current: ImageRow[] = [], used = 0;
  for (const row of rows) {
    if (current.length && used + row.height > available) {pages.push(current); current = []; used = 0;}
    current.push(row); used += row.height;
  }
  if (current.length || !pages.length) pages.push(current);
  const files: HourlyCompanyPngFile[] = [];
  try {
    for (const [pageIndex, pageRows] of pages.entries()) {
      const bodyHeight = pageRows.length ? pageRows.reduce((sum, row) => sum + row.height, 0) : 90;
      const height = tableTop + headerHeight + bodyHeight + footerHeight;
      canvas.width = Math.round(WIDTH * SCALE); canvas.height = Math.ceil(height * SCALE);
      context.scale(SCALE, SCALE); context.textBaseline = 'top'; context.textAlign = 'left';
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, WIDTH, height);
      context.fillStyle = '#1c695e'; context.fillRect(0, 0, WIDTH, 12);
      context.fillStyle = '#1c695e'; font(19, true); context.fillText('PROBASHLINK', MARGIN, 37);
      const workspace = t('মাস্টার রিপোর্ট', 'MASTER REPORT');
      context.fillStyle = '#687b89'; font(16, true); context.fillText(workspace, WIDTH - MARGIN - context.measureText(workspace).width, 40);
      context.fillStyle = '#152e42'; font(39, true);
      companyLines.forEach((line, index) => context.fillText(line, MARGIN, titleTop + index * 50));
      context.fillStyle = '#536d7c'; font(24); context.fillText(t('ঘণ্টাভিত্তিক রিপোর্ট · বর্তমান LEAD ON স্টাফ', 'Hourly report · Currently Lead ON staff'), MARGIN, reportTop);
      context.fillStyle = '#eff6f4'; context.fillRect(MARGIN, metadataTop, CONTENT, 84);
      context.fillStyle = '#245849'; font(20, true); context.fillText(dateLabel, MARGIN + 20, metadataTop + 15);
      const periodLabel = `${period} · ${t('বাংলাদেশ সময়', 'Bangladesh time')}`;
      context.fillText(periodLabel, MARGIN + 470, metadataTop + 15);
      context.fillStyle = '#5c746d'; font(16);
      const staffCount = company.staff.filter(staff => staff.key !== 'reply-sender-unresolved').length;
      context.fillText(`${t('LEAD ON স্টাফ', 'Lead ON staff')}: ${number(staffCount)}`, MARGIN + 20, metadataTop + 49);
      context.fillText(currentHour ? t('চলতি ঘণ্টা · এখন পর্যন্ত', 'Current hour · So far') : t('নির্বাচিত ঘণ্টার শেষের হিসাব', 'Selected hour · End-of-hour snapshot'), MARGIN + 470, metadataTop + 49);
      if (warningLines.length) {
        context.fillStyle = sample ? '#fff2dc' : '#fff8e9'; context.fillRect(MARGIN, warningTop, CONTENT, warningHeight);
        context.fillStyle = '#855916'; font(19);
        warningLines.forEach((line, index) => context.fillText(line, MARGIN + 20, warningTop + 14 + index * 29));
      }
      context.fillStyle = '#203f51'; context.fillRect(MARGIN, tableTop, CONTENT, headerHeight);
      context.fillStyle = '#ffffff'; font(19, true);
      let columnX = MARGIN;
      headerLines.forEach((lines, column) => {
        lines.forEach((line, index) => {const x = column === 0 ? columnX + 18 : columnX + (COLUMNS[column] - context.measureText(line).width) / 2; context.fillText(line, x, tableTop + 14 + index * 28);});
        columnX += COLUMNS[column];
      });
      let y = tableTop + headerHeight;
      if (!pageRows.length) {
        context.fillStyle = '#f5f8fa'; context.fillRect(MARGIN, y, CONTENT, bodyHeight);
        context.fillStyle = '#657b89'; font(21); context.fillText(t('বর্তমানে LEAD ON থাকা কোনো স্টাফ নেই।', 'No staff currently have Lead ON.'), MARGIN + 20, y + 28);
        y += bodyHeight;
      }
      for (const [rowIndex, row] of pageRows.entries()) {
        context.fillStyle = rowIndex % 2 ? '#ffffff' : '#f3f7f9'; context.fillRect(MARGIN, y, CONTENT, row.height);
        context.fillStyle = '#203c4e'; font(22, true);
        row.name.forEach((line, index) => context.fillText(line, MARGIN + 18, y + 14 + index * 31));
        context.fillStyle = '#687d88'; font(16);
        row.hint.forEach((line, index) => context.fillText(line, MARGIN + 18, y + 15 + row.name.length * 31 + index * 23));
        let x = MARGIN + COLUMNS[0];
        row.values.forEach((value, index) => {
          context.fillStyle = value === '—' ? '#7c8d97' : index === 2 && value !== number(0) ? '#966422' : '#203f51'; font(25, true);
          context.fillText(value, x + (COLUMNS[index + 1] - context.measureText(value).width) / 2, y + (row.height - 33) / 2);
          x += COLUMNS[index + 1];
        });
        y += row.height; context.strokeStyle = '#dfe8ec'; context.lineWidth = 1;
        context.beginPath(); context.moveTo(MARGIN, y); context.lineTo(WIDTH - MARGIN, y); context.stroke();
      }
      context.strokeStyle = '#d4e1e7'; context.strokeRect(MARGIN, tableTop, CONTENT, y - tableTop);
      context.fillStyle = '#315b61'; font(15, true);
      context.fillText('PROBASHLINK · ' + t('ঘণ্টাভিত্তিক স্টাফ রিপোর্ট', 'HOURLY STAFF REPORT'), MARGIN, height - 43);
      const pageLabel = `${t('অংশ', 'Part')} ${number(pageIndex + 1)} / ${number(pages.length)}`;
      context.fillText(pageLabel, WIDTH - MARGIN - context.measureText(pageLabel).width, height - 43);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error('HOURLY_IMAGE_RENDER_FAILED')), 'image/png'));
      files.push({blob, filename: hourlyCompanyImageFilename(input, pageIndex + 1, pages.length), page: pageIndex + 1, pages: pages.length});
      canvas.width = 0; canvas.height = 0;
    }
  } finally {canvas.width = 0; canvas.height = 0;}
  return files;
}

export function downloadHourlyCompanyPng(file: HourlyCompanyPngFile) {
  const url = URL.createObjectURL(file.blob), link = document.createElement('a');
  link.href = url; link.download = file.filename; link.style.display = 'none';
  document.body.appendChild(link);
  try {link.click();} finally {link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60_000);}
}
