import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {validateManualFingerNoticeContext, sameManualFingerNotice} from './notice-plan';
import {checkManualFingerTemplate, deliverManualFingerNotice, validManualFingerSender, type ManualFingerDeliveryPorts} from './delivery';
import {manualFingerDeliveryLedger} from './delivery-store';
import {validateFingerScheduleBytes, FINGER_SCHEDULE_MAX_BYTES} from '@/lib/mofa-passengers/finger-validation';

export type ManualFingerWorkerPorts = {sender: ManualFingerDeliveryPorts['sender']; transport?: typeof fetch; deadline?: number};
export async function processManualFingerNotice(service: SupabaseClient, noticeId: string, ports: ManualFingerWorkerPorts) {
  if (ports.deadline !== undefined && Date.now() + 95000 >= ports.deadline) return {state: 'deferred' as const};
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(noticeId)) throw Error('INVALID_MANUAL_FINGER_NOTICE_ID');
  const context = async () => {
    const r = await service.rpc('app_mofa_manual_notice_context', {p_notice: noticeId});
    if (r.error) throw Error('MANUAL_FINGER_CONTEXT_FAILED');
    return r.data === null ? null : validateManualFingerNoticeContext(r.data, noticeId);
  };
  const n = await context(); if (!n || !n.recipients.length) return {state: 'idle' as const};
  const sender = await ports.sender(); if (!validManualFingerSender(sender)) return {state: 'setup_required' as const};
  const transport = ports.transport ?? fetch;
  // A missing/changed template defers the notice without transferring any private document.
  try {if (!await checkManualFingerTemplate(sender, transport)) return {state: 'template_unverified' as const};}
  catch {return {state: 'deferred' as const};}
  const file = await service.storage.from(n.media.bucket).download(n.media.path);
  if (file.error || !file.data || file.data.size !== n.media.size || file.data.size > FINGER_SCHEDULE_MAX_BYTES) throw Error('MANUAL_FINGER_FILE_UNAVAILABLE');
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== n.media.sha256) throw Error('MANUAL_FINGER_FILE_CHANGED');
  await validateFingerScheduleBytes(bytes, n.media.size);
  const fresh = await context(), freshSender = await ports.sender();
  if (!fresh || !sameManualFingerNotice(n, fresh) || !fresh.recipients.length) return {state: 'deferred' as const};
  if (!validManualFingerSender(freshSender) || freshSender.token !== sender.token) return {state: 'setup_required' as const};
  if (ports.deadline !== undefined && Date.now() + 95000 >= ports.deadline) return {state: 'deferred' as const};
  const form = new FormData(); form.set('messaging_product', 'whatsapp'); form.set('type', 'application/pdf');
  form.set('file', new Blob([bytes], {type: 'application/pdf'}), 'finger-schedule.pdf');
  const upload = await transport(`https://graph.facebook.com/v25.0/${sender.phoneId}/media`, {method: 'POST', headers: {Authorization: `Bearer ${sender.token}`}, body: form, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)});
  if (!upload.ok) throw Error('MANUAL_FINGER_MEDIA_UPLOAD_FAILED');
  const media = await upload.json(); if (typeof media.id !== 'string' || !/^\d{5,40}$/.test(media.id)) throw Error('MANUAL_FINGER_MEDIA_UNCONFIRMED');
  const results = [];
  for (const phone of n.recipients) {
    const ledger = manualFingerDeliveryLedger(service, noticeId);
    results.push(await deliverManualFingerNotice(n, phone, media.id, {...ports, ...ledger, begin: async (key, hash, payload) => {
      const current = await context();
      if (!current || !sameManualFingerNotice(n, current) || !current.recipients.includes(phone)) return false;
      return ledger.begin(key, hash, payload);
    }}));
  }
  return {state: 'processed' as const, results};
}
/** Reuse the existing authorized cron invocation; no second timer or historic notice creation. */
export async function processManualFingerNoticeBatch(service: SupabaseClient, ports: ManualFingerWorkerPorts, deadline = Date.now() + 240000) {
  const batch = await service.rpc('app_mofa_manual_notice_batch');
  if (batch.error || !Array.isArray(batch.data) || batch.data.length > 5) throw Error('MANUAL_FINGER_QUEUE_UNAVAILABLE');
  const results = [];
  for (const id of batch.data.slice(0, 2)) {
    if (Date.now() >= deadline) break;
    try {results.push(await processManualFingerNotice(service, id, {...ports, deadline}));} catch {results.push({state: 'deferred'});}
  }
  return results;
}
