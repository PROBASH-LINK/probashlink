export type FileKind = { mime: string; extension: string };
export function detectFile(bytes: Uint8Array): FileKind | null {
  if (bytes.length < 8) return null;
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) return { mime: 'application/pdf', extension: 'pdf' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: 'image/jpeg', extension: 'jpg' };
  if ([137,80,78,71,13,10,26,10].every((value, i) => bytes[i] === value)) return { mime: 'image/png', extension: 'png' };
  return null;
}

export function storedObject(value: string, origins: string[], buckets: readonly string[]): { bucket: string; path: string } | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !origins.includes(url.origin) || url.username || url.password || url.search || url.hash) return null;
    const match = url.pathname.match(/^\/storage\/v1\/object\/(?:public|authenticated)\/([^/]+)\/(.+)$/);
    if (!match || !buckets.includes(match[1])) return null;
    const path = decodeURIComponent(match[2]);
    if (path.length > 1024 || /[\\%\u0000-\u001f\u007f]/.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) return null;
    return { bucket: match[1], path };
  } catch { return null; }
}

export function csvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const safe = /^[\s\u0000-\u001f]*[=+\-@]/u.test(raw) || /^[\t\r\n]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}
