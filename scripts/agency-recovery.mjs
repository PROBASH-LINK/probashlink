// Offline encrypted bundle for reviewed local inputs. Keys are supplied by the caller.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function validate(manifest, files) {
  if (!/^[a-f0-9]{64}$/.test(manifest.snapshot) || !manifest.project || !manifest.entries.length)
    throw Error('Invalid capture boundary');
  const paths = new Set();
  for (const {path, sha256} of manifest.entries) {
    if (!path || path.startsWith('/') || path.split('/').some(p => !p || p === '.' || p === '..') ||
        paths.has(path) || !files.has(path) || hash(files.get(path)) !== sha256)
      throw Error('Incomplete or inconsistent recovery input');
    paths.add(path);
  }
  if (paths.size !== files.size) throw Error('Unexpected recovery input');
}
export function sealCapture(manifest, files, key) {
  validate(manifest, files);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const payload = Buffer.from(JSON.stringify({manifest, files:[...files].map(([p,b])=>[p,b.toString('base64')])}));
  const body = Buffer.concat([cipher.update(payload), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
export function restoreCapture(bundle, expected, key) {
  const decipher = createDecipheriv('aes-256-gcm', key, bundle.subarray(0,12));
  decipher.setAuthTag(bundle.subarray(12,28));
  const payload = JSON.parse(Buffer.concat([decipher.update(bundle.subarray(28)),decipher.final()]).toString());
  if (JSON.stringify(payload.manifest) !== JSON.stringify(expected)) throw Error('Capture boundary mismatch');
  const files = new Map(payload.files.map(([p,b])=>[p,Buffer.from(b,'base64')]));
  validate(expected,files);
  return files;
}
