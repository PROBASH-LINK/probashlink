import type { OkalaGroup, OkalaMember, VisaRecord } from '@/components/passports/OkalaVisaClient';

export type OkalaGroupListData = {
  processingOffice: string;
  position: string;
  visaNumber: string;
  okalaId: string;
  passengers: { name: string; passportNo: string; sourceOffice?: string }[];
};

const display = (value: string) => value.trim().replace(/\s+/g, ' ').toUpperCase() || '-';

/** Includes issued passengers without mixing groups or reintroducing archived people. */
export function buildOkalaGroupListData(group: OkalaGroup, visas: VisaRecord[]): OkalaGroupListData {
  if (group.archived) throw Error('OKALA_IMAGE_GROUP_UNAVAILABLE');
  const passengers: OkalaGroupListData['passengers'] = [];
  const ids = new Set<string>(), passengerIdentities = new Set<string>(), passportNumbers = new Set<string>();
  const archivedIds = new Set(group.members.filter(member => member.groupId === group.id && member.archived).map(member => member.id));
  const add = (member: OkalaMember) => {
    if (member.groupId !== group.id || member.archived || archivedIds.has(member.id)) return;
    const passportNo = display(member.passportNo);
    const identity = member.source === 'processing-only' ? `processing-only:${member.processingPassportId}` : `registered:${member.passportId}`;
    if (ids.has(member.id) || passengerIdentities.has(identity) || (passportNo !== '-' && passportNumbers.has(passportNo))) return;
    ids.add(member.id); passengerIdentities.add(identity); passportNumbers.add(passportNo);
    passengers.push({ name: display(member.name), passportNo, ...(member.source === 'processing-only' ? { sourceOffice: display(member.sourceOffice) } : {}) });
  };
  group.members.forEach(add);
  visas.filter(visa => visa.issued && visa.group.id === group.id).forEach(add);
  const office = display(group.office);
  const processingOffice = office === 'AL ISLAH RL-1628' ? 'AL ISLAH INTERNATIONAL RL-1628' : office;
  return { processingOffice, position: display(group.profession), visaNumber: display(group.visaNumber), okalaId: display(group.identity), passengers };
}

export function okalaGroupListImageFilename(group: Pick<OkalaGroup, 'identity' | 'serial'>): string {
  const identity = group.identity.toUpperCase().replace(/[^A-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return `OKALA-${identity || group.serial || 'GROUP'}-PASSENGERS.png`;
}

let fontReady: Promise<void> | undefined;
async function loadListFont(): Promise<void> {
  if (!fontReady) fontReady = (async () => {
    const { OKALA_LIST_FONT_BASE64 } = await import('./group-list-image-font');
    const bytes = Uint8Array.from(atob(OKALA_LIST_FONT_BASE64), character => character.charCodeAt(0));
    const face = new FontFace('OkalaListImage', bytes);
    document.fonts.add(await face.load());
  })().catch(error => { fontReady = undefined; throw error; });
  await fontReady;
}

function wrappedLines(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' '), lines: string[] = [];
  let line = '';
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const word of words) {
    const joined = line ? `${line} ${word}` : word;
    if (context.measureText(joined).width <= maxWidth) { line = joined; continue; }
    if (line) { lines.push(line); line = ''; }
    if (context.measureText(word).width <= maxWidth) { line = word; continue; }
    for (const { segment } of graphemes.segment(word)) {
      if (line && context.measureText(line + segment).width > maxWidth) { lines.push(line); line = ''; }
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['-'];
}

/** Draws entirely in-browser: no server request, uploaded document, or record mutation. */
export async function createOkalaGroupListImageBlob(group: OkalaGroup, visas: VisaRecord[], companyLabel: string): Promise<Blob> {
  const data = buildOkalaGroupListData(group, visas);
  const company = display(companyLabel);
  if (company === '-') throw Error('OKALA_IMAGE_COMPANY_REQUIRED');
  await loadListFont();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw Error('OKALA_IMAGE_RENDER_FAILED');
  const width = 1400, margin = 48, contentWidth = width - margin * 2, scale = 2;
  const columns = [62, 402, 228, 302, 310];
  const font = (size: number, bold = false) => { context.font = `${bold ? '700' : '400'} ${size}px OkalaListImage`; };
  const titleTop = 77;
  font(34, true);
  const officeLines = wrappedLines(context, data.processingOffice, contentWidth);
  const countTop = titleTop + officeLines.length * 44 + 8;
  const metadataTop = countTop + 42;
  font(26, true);
  const positionLines = wrappedLines(context, data.position, contentWidth - 40);
  const positionTop = metadataTop + 42;
  const metadataBottom = positionTop + positionLines.length * 35 + 16;
  const tableTop = metadataBottom + 24;
  font(20);
  const rows = data.passengers.map((passenger, index) => {
    const values = [String(index + 1), passenger.name, passenger.passportNo, data.visaNumber, data.okalaId];
    const cells = values.map((value, column) => { font(20, column === 1); return wrappedLines(context, value, columns[column] - 28); });
    font(14);
    const sourceLines = passenger.sourceOffice ? wrappedLines(context, `PROCESSING-ONLY · SOURCE OFFICE: ${passenger.sourceOffice}`, columns[1] - 28) : [];
    const nameHeight = cells[1].length * 28 + (sourceLines.length ? 8 + sourceLines.length * 21 : 0);
    return { cells, sourceLines, height: Math.max(56, Math.max(...cells.map(lines => lines.length)) * 28 + 24, nameHeight + 24) };
  });
  font(15);
  const footerLines = wrappedLines(context, `${company}  |  OKALA GROUP LIST`, contentWidth);
  const height = tableTop + 58 + (rows.length ? rows.reduce((sum, row) => sum + row.height, 0) : 86) + 60 + footerLines.length * 22;
  // Fail explicitly rather than truncate an unexpectedly large/malformed group.
  if (width * height * scale * scale > 40_000_000) throw Error('OKALA_IMAGE_TOO_LARGE');
  canvas.width = width * scale; canvas.height = height * scale;
  context.scale(scale, scale);
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height);
  context.textBaseline = 'top';
  context.fillStyle = '#16766d'; context.fillRect(0, 0, width, 10);
  font(19, true);
  context.fillText('PROCESSING OFFICE', margin, 39);
  context.fillStyle = '#182b3a'; font(34, true);
  officeLines.forEach((line, index) => context.fillText(line, margin, titleTop + index * 44));
  context.fillStyle = '#526777'; font(18);
  const count = `${data.passengers.length} PASSENGER${data.passengers.length === 1 ? '' : 'S'}`;
  context.fillText(count, width - margin - context.measureText(count).width, countTop);
  context.fillStyle = '#edf6f4'; context.fillRect(margin, metadataTop, contentWidth, metadataBottom - metadataTop);
  context.fillStyle = '#5b716f'; font(15, true);
  context.fillText('POSITION / PROFESSION', margin + 20, metadataTop + 18);
  context.fillStyle = '#155f58'; font(26, true);
  positionLines.forEach((line, index) => context.fillText(line, margin + 20, positionTop + index * 35));
  context.fillStyle = '#164b51'; context.fillRect(margin, tableTop, contentWidth, 58);
  const headings = ['SL', 'PASSENGER NAME', 'PASSPORT NUMBER', 'VISA NUMBER', 'OKALA ID'];
  let x = margin;
  font(17, true); context.fillStyle = '#ffffff';
  headings.forEach((heading, index) => { context.fillText(heading, x + 14, tableTop + 19); x += columns[index]; });
  let y = tableTop + 58;
  if (!rows.length) {
    context.fillStyle = '#f6f9fb'; context.fillRect(margin, y, contentWidth, 86);
    context.fillStyle = '#596d7a'; font(20); context.fillText('NO PASSENGERS ADDED TO THIS GROUP', margin + 20, y + 29);
    y += 86;
  }
  rows.forEach((row, rowIndex) => {
    context.fillStyle = rowIndex % 2 ? '#ffffff' : '#f2f7f8';
    context.fillRect(margin, y, contentWidth, row.height);
    let cellX = margin;
    row.cells.forEach((lines, column) => {
      font(20, column === 1); context.fillStyle = column === 0 ? '#66808a' : '#243b4b';
      lines.forEach((line, lineIndex) => context.fillText(line, cellX + 14, y + 14 + lineIndex * 28));
      if (column === 1 && row.sourceLines.length) {
        font(14); context.fillStyle = '#617581';
        row.sourceLines.forEach((line, lineIndex) => context.fillText(line, cellX + 14, y + 14 + lines.length * 28 + 8 + lineIndex * 21));
      }
      cellX += columns[column];
    });
    y += row.height;
    context.strokeStyle = '#d9e5e8'; context.lineWidth = 1;
    context.beginPath(); context.moveTo(margin, y); context.lineTo(width - margin, y); context.stroke();
  });
  context.strokeStyle = '#d9e5e8'; context.lineWidth = 1;
  context.strokeRect(margin, tableTop, contentWidth, y - tableTop);
  context.fillStyle = '#617581'; font(15);
  footerLines.forEach((line, index) => context.fillText(line, margin, y + 30 + index * 22));
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error('OKALA_IMAGE_RENDER_FAILED')), 'image/png'));
  canvas.width = 0; canvas.height = 0;
  return blob;
}

export async function downloadOkalaGroupListImage(group: OkalaGroup, visas: VisaRecord[], companyLabel: string): Promise<void> {
  const blob = await createOkalaGroupListImageBlob(group, visas, companyLabel);
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = okalaGroupListImageFilename(group); link.style.display = 'none';
  document.body.appendChild(link);
  try { link.click(); } finally {
    link.remove();
    // Let the browser acquire the Blob before releasing its download URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
