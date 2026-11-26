import type {CompanyId, IsolatedCompanyId} from '../companies/catalog';
import {isUuid} from '../security/policy';
import {validPassportUpload, type PassportReaderKind} from './registration-model';
import {passportUploadDestination} from './storage-ticket';

/** A reservation identifies a file. The consumer still verifies stored bytes before attachment. */
export async function uploadPassportFile(company: CompanyId, kind: PassportReaderKind, file: File, reservation: string | undefined, signal: AbortSignal) {
  const description = {company, kind, fileName: file.name, mimeType: file.type, byteSize: file.size};
  if (!validPassportUpload(description)) throw Error('INVALID_PASSPORT_UPLOAD');
  const headers: Record<string, string> = {'Content-Type': 'application/json'};
  if (company !== 'alislah') {
    if (!isUuid(reservation)) throw Error('REQUEST_ID_REQUIRED');
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    headers['Idempotency-Key'] = reservation;
    headers['X-Content-SHA256'] = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  }
  signal.throwIfAborted();
  const ticket = await fetch('/api/passport-reader/uploads', {
    method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    headers, body: JSON.stringify(description), signal,
  });
  const result = await ticket.json().catch(() => ({}));
  if (!ticket.ok || !isUuid(result?.ref)) throw Error(typeof result?.error === 'string' ? result.error : 'UPLOAD_FAILED');
  if (result.storageMode === 'local') {
    // Local preview (owner, 27 Nov 2026): the bytes go to this origin's disposable store, never to a hosted bucket.
    if (typeof result.uploadUrl !== 'string' || !result.uploadUrl.startsWith('/api/passport-reader/local-upload?ref=' + result.ref)) throw Error('INVALID_PASSPORT_UPLOAD_TICKET');
    const form = new FormData(); form.append('file', file, file.name);
    signal.throwIfAborted();
    const stored = await fetch(result.uploadUrl, {method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store', body: form, signal});
    if (!stored.ok) throw Error('UPLOAD_FAILED');
    return result.ref;
  }
  if (result.storageMode !== undefined && result.storageMode !== 'central') throw Error('INVALID_PASSPORT_UPLOAD_TICKET');
  const destination = passportUploadDestination(company, result.ref, result.uploadUrl, undefined, result.storageMode === 'central');
  signal.throwIfAborted();
  const put = await fetch(destination, {
    method: 'PUT', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    headers: {'Content-Type': file.type, 'x-upsert': 'false'}, body: file, signal,
  });
  if (!put.ok) {
    let duplicate = put.status === 409;
    if (company !== 'alislah' && put.status === 400) {
      const error = await put.json().catch(() => null);
      duplicate = error?.error === 'Duplicate' || error?.code === 'ResourceAlreadyExists' || error?.code === 'KeyAlreadyExists';
    }
    if (company === 'alislah' || !duplicate) throw Error('UPLOAD_FAILED');
  }
  signal.throwIfAborted();
  return result.ref;
}

export async function verifiedOperationsScan(company: IsolatedCompanyId, file: File, reservation: string, signal: AbortSignal) {
  const fileId = await uploadPassportFile(company, 'passport', file, reservation, signal);
  const response = await fetch('/api/operations/scan/verify', {
    method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({company, fileId}), signal,
  });
  const proof = await response.json().catch(() => null);
  signal.throwIfAborted();
  if (!response.ok || proof?.company !== company || proof?.fileId !== fileId) throw Error('পাসপোর্ট স্ক্যান যাচাই হয়নি। আবার চেষ্টা করুন।');
  return fileId;
}
