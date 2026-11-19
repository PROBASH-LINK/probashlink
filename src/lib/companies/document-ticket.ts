import type {IsolatedCompanyId} from './catalog';
import {centralBusinessOrigin,companyDataOrigin} from './business-project';

export function companyDocumentUrl(company: IsolatedCompanyId, url: unknown, objectPath: unknown, upload: boolean, origin=companyDataOrigin(company)) {
  if (origin !== companyDataOrigin(company) && origin !== centralBusinessOrigin) throw Error('Invalid company document destination.');
  if (typeof url !== 'string' || typeof objectPath !== 'string' || !objectPath || objectPath.length > 1024) {
    throw Error('Invalid company document ticket.');
  }
  const parts = objectPath.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[\\?#%]/.test(part) ||
      [...part].some(character => character.charCodeAt(0) < 32))) throw Error('Invalid company document path.');
  const target = new URL(url);
  const bucket = company === 'thawabet' ? 'thawabet-receipts' : company + '-operations';
  const expected = '/storage/v1/object/' + (upload ? 'upload/sign/' : 'sign/') + bucket + '/' + parts.map(encodeURIComponent).join('/');
  if (target.origin !== origin || target.pathname !== expected || target.username || target.password ||
      target.hash || target.searchParams.size !== 1 || !target.searchParams.get('token')) throw Error('Invalid company document destination.');
  return target.href;
}

type Ticket = {id: string | number; path?: string; uploadUrl: string; ref: string; storageOrigin?: string};
type Save = (action: string, input: Record<string,unknown>, requestId: string) => Promise<Ticket>;

/** A lost acknowledgement can be retried with the same reserved object and file ID. */
export function companyDocumentUploader(company: IsolatedCompanyId, save: Save) {
  type Attempt = {reservationId: string; confirmationId: string; ticket?: Ticket; sent?: boolean; ref?: string; running?: Promise<string>};
  const pending = new WeakMap<File,Map<string,Attempt>>();
  return (file: File, purpose: string, id?: number): Promise<string> => {
    if (!file.size || file.size > 5242880 || !['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type) ||
        (purpose === 'scan' && file.type === 'application/pdf') ||
        (company === 'thawabet' && (purpose !== 'receipt' || !Number.isSafeInteger(id) || Number(id) <= 0))) {
      return Promise.reject(Error('Use a supported image or PDF up to 5 MB. Passport scans require an image.'));
    }
    const key = JSON.stringify([purpose,id ?? null]);
    const scopes = pending.get(file) ?? new Map<string,Attempt>();
    pending.set(file,scopes);
    const attempt: Attempt = scopes.get(key) ?? {reservationId:crypto.randomUUID(), confirmationId:crypto.randomUUID()};
    scopes.set(key,attempt);
    if (attempt.ref) return Promise.resolve(attempt.ref);
    if (attempt.running) return attempt.running;
    const perform = async () => {
      const input = company === 'thawabet' ? {id,mime:file.type,size:file.size} : {id:id ?? null,purpose,mime:file.type,size:file.size};
      const ticket = attempt.ticket ??= await save('document-ticket',input,attempt.reservationId);
      if (typeof ticket.id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(ticket.id)) {
        throw Error('Invalid company document identifier.');
      }
      const url = companyDocumentUrl(company,ticket.uploadUrl,ticket.path,true,ticket.storageOrigin);
      const finalize = async () => {
        const result = await save('document-finish',{fileId:ticket.id},attempt.confirmationId);
        if (typeof result.ref !== 'string' || !result.ref.trim()) throw Error('Document confirmation unavailable.');
        attempt.ref = result.ref;
        return result.ref;
      };
      if (attempt.sent) {
        try { return await finalize(); } catch { /* The reserved object may still need its first successful upload. */ }
      }
      attempt.sent = true;
      const response = await fetch(url,{method:'PUT',headers:{'Content-Type':file.type,'x-upsert':'false'},body:file,
        redirect:'error',credentials:'omit',signal:AbortSignal.timeout(60000)});
      if (!response.ok && response.status !== 409) throw Error('Document upload could not be confirmed. Retry with the same file.');
      return finalize();
    };
    attempt.running = perform().finally(() => { delete attempt.running; });
    return attempt.running;
  };
}
