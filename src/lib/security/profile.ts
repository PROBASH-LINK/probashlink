import { detectFile } from '@/lib/documents/format';

export function validProfileImage(value: unknown, maxBytes: number): boolean {
  if (value === null) return true;
  if (typeof value !== 'string') return false;
  const match = value.match(/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || match[2].length > Math.ceil(maxBytes / 3) * 4) return false;
  try {
    const bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0));
    return bytes.length <= maxBytes && detectFile(bytes)?.mime === match[1];
  } catch { return false; }
}
