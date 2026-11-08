import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {validateVisaNoticeContext, sameVisaNotice} from './notice-plan';
import {checkVisaTemplate, deliverVisaNotice, validVisaSender, type VisaDeliveryPorts} from './delivery';
import {visaDeliveryLedger} from './delivery-store';
import {validateVisaPdfBytes, VISA_PDF_MAX_BYTES} from './notice-pdf';

export type VisaWorkerPorts = {sender: VisaDeliveryPorts['sender']; transport?: typeof fetch; deadline?: number};
export async function processVisaNotice(service: SupabaseClient, noticeId: string, ports: VisaWorkerPorts) {
  if (ports.deadline !== undefined && Date.now() + 95000 >= ports.deadline) return {state: 'deferred' as const};
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(noticeId)) throw Error('INVALID_VISA_NOTICE_ID');
  const context = async () => {
    const r = await service.rpc('app_visa_notice_context', {p_notice: noticeId});
    if (r.error) throw Error('VISA_CONTEXT_FAILED');
    return r.data === null ? null : validateVisaNoticeContext(r.data, noticeId);
  };
  const n = await context(); if (!n || !n.recipients.length) return {state: 'idle' as const};
  const sender = await ports.sender(); if (!validVisaSender(sender)) return {state: 'setup_required' as const};
  const transport = ports.transport ?? fetch;
  // A missing/changed template defers the notice without transferring any private document.
  try {if (!await checkVisaTemplate(sender, transport)) return {state: 'template_unverified' as const};}
  catch {return {state: 'deferred' as const};}
  const file = await service.storage.from(n.media.bucket).download(n.media.path);
  if (file.error || !file.data || file.data.size !== n.media.size || file.data.size > VISA_PDF_MAX_BYTES) throw Error('VISA_FILE_UNAVAILABLE');
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== n.media.sha256) throw Error('VISA_FILE_CHANGED');
  await validateVisaPdfBytes(bytes, n.media.size);
  const fresh = await context(), freshSender = await ports.sender();
  if (!fresh || !sameVisaNotice(n, fresh) || !fresh.recipients.length) return {state: 'deferred' as const};
  if (!validVisaSender(freshSender) || freshSender.token !== sender.token) return {state: 'setup_required' as const};
  if (ports.deadline !== undefined && Date.now() + 95000 >= ports.deadline) return {state: 'deferred' as const};
  const form = new FormData(); form.set('messaging_product', 'whatsapp'); form.set('type', 'application/pdf');
  form.set('file', new Blob([bytes], {type: 'application/pdf'}), 'visa.pdf');
  const upload = await transport(`https://graph.facebook.com/v25.0/${sender.phoneId}/media`, {method: 'POST', headers: {Authorization: `Bearer ${sender.token}`}, body: form, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)});
  if (!upload.ok) throw Error('VISA_MEDIA_UPLOAD_FAILED');
  const media = await upload.json(); if (typeof media.id !== 'string' || !/^\d{5,40}$/.test(media.id)) throw Error('VISA_MEDIA_UNCONFIRMED');
  const results = [];
  for (const phone of n.recipients) {
    const ledger = visaDeliveryLedger(service, noticeId);
    results.push(await deliverVisaNotice(n, phone, media.id, {...ports, ...ledger, begin: async (key, hash, payload) => {
      const current = await context();
      if (!current || !sameVisaNotice(n, current) || !current.recipients.includes(phone)) return false;
      return ledger.begin(key, hash, payload);
    }}));
  }
  return {state: 'processed' as const, results};
}
/** Reuse the existing authorized cron invocation; no second timer or historic notice creation. */
export async function processVisaNoticeBatch(service: SupabaseClient, ports: VisaWorkerPorts, deadline = Date.now() + 240000) {
  const batch = await service.rpc('app_visa_notice_batch', {p_after: null});
  if (batch.error || !Array.isArray(batch.data) || batch.data.length > 5) throw Error('VISA_QUEUE_UNAVAILABLE');
  const results = [];
  for (const id of batch.data.slice(0, 2)) {
    if (Date.now() >= deadline) break;
    try {results.push(await processVisaNotice(service, id, {...ports, deadline}));} catch {results.push({state: 'deferred'});}
  }
  return results;
}
