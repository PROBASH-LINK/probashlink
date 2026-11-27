import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function customerPreviewDirectory(): string {
  const uid = process.getuid?.();
  if (uid === undefined) throw new Error('Local preview unavailable');
  const checkout = createHash('sha256').update(realpathSync(process.cwd())).digest('hex').slice(0, 12);
  const path = join(tmpdir(), 'probashlink-medical-s22-' + uid + '-' + checkout);
  mkdirSync(path, {mode: 0o700, recursive: true});
  const stat = lstatSync(path);
  if (!stat.isDirectory() || stat.uid !== uid || (stat.mode & 0o077) !== 0) throw new Error('Local preview unavailable');
  return path;
}
