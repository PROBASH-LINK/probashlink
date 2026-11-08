/** Display metadata only. Sending, validation and authenticated media reads stay server-side. */
export function mediaSize(value: unknown) {
  const bytes = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : 0;
  if (!Number.isSafeInteger(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

export function documentDetails(filename: string, media: Record<string, unknown>) {
  const extension = filename.split('.').at(-1)?.toUpperCase() || '';
  const known = ['PDF', 'DOC', 'DOCX', 'XLS', 'XLSX', 'PPT', 'PPTX', 'TXT', 'CSV'];
  const mime = typeof media.mime_type === 'string' ? media.mime_type.toLowerCase() : '';
  const type = filename.includes('.') && known.includes(extension) ? extension : mime === 'application/pdf' ? 'PDF' : 'Document';
  const size = mediaSize(media.file_size ?? media.size);
  return {type, size, description: [type, size].filter(Boolean).join(' · ')};
}

export function mediaTime(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
  const seconds = Math.floor(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function mediaDownloadName(label: string) {
  const name = label.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').split(/[\\/]/).at(-1)?.replace(/^\.+/, '').trim().slice(0, 180);
  return name || 'attachment';
}

/** Swap the fitted box when rotating so portrait and landscape images remain fully visible. */
export function mediaImageBounds(width: number, height: number, rotation: number) {
  const w = Number.isFinite(width) ? Math.max(0, width) : 0, h = Number.isFinite(height) ? Math.max(0, height) : 0;
  return Math.abs(rotation % 180) === 90 ? {width: h, height: w} : {width: w, height: h};
}

export function clampMediaZoom(value: number) {
  return Number.isFinite(value) ? Math.min(4, Math.max(1, value)) : 1;
}

/** A transformed image can be dragged only as far as its scaled canvas allows. */
export function clampMediaPan(x: number, y: number, zoom: number, width: number, height: number) {
  const scale = clampMediaZoom(zoom) - 1;
  const maxX = Math.max(0, width) * scale / 2, maxY = Math.max(0, height) * scale / 2;
  return {x: Math.max(-maxX, Math.min(maxX, Number.isFinite(x) ? x : 0)), y: Math.max(-maxY, Math.min(maxY, Number.isFinite(y) ? y : 0))};
}
