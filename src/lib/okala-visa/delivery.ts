import 'server-only';
import {createHash} from 'node:crypto';
import {whatsappSubmission} from '../../../supabase/functions/_shared/official-meta/whatsapp-ack';
import {templateComponentsHash} from '@/lib/takamol/delivery';
import {buildVisaNoticePlan, type VisaNoticeContext} from './notice-plan';
import manifest from './notice-template-manifest.json';

export type VisaSender = {enabled: true; company: 'alislah'; phoneId: string; wabaId: string; token: string; version: 'v25.0'};
export type VisaDeliveryPorts = {
  sender: () => Promise<VisaSender | null>;
  begin: (key: string, hash: string, payloadText: string) => Promise<boolean>;
  finish: (key: string, state: 'accepted' | 'uncertain', providerId: string | null) => Promise<boolean>;
  transport?: typeof fetch;
  /** Leave enough invocation time for claim, POST, and durable acknowledgement. */
  deadline?: number;
};
export const validVisaSender = (s: VisaSender | null): s is VisaSender => !!s && s.enabled === true && s.company === 'alislah' && s.phoneId === '1316430438228100' && s.wabaId === '1388377416316756' && s.version === 'v25.0' && typeof s.token === 'string' && s.token.length >= 20 && s.token.length <= 4096 && !/\s/.test(s.token);
export function approvedVisaTemplate(value: unknown) {
  if (!value || typeof value !== 'object' || !('data' in value) || !Array.isArray(value.data)) return false;
  const matches = value.data.filter(t => t && typeof t === 'object' && t.name === manifest.name && t.language === 'bn');
  if (matches.length !== 1) return false;
  const t = matches[0];
  return t.id === manifest.id && t.status === 'APPROVED' && t.category === 'UTILITY' && Array.isArray(t.components) &&
    templateComponentsHash(t.components) === manifest.componentsSha256 && templateComponentsHash(manifest.components) === manifest.componentsSha256;
}
export async function checkVisaTemplate(sender: VisaSender, transport: typeof fetch = fetch) {
  if (!validVisaSender(sender)) return false;
  const r = await transport(`https://graph.facebook.com/v25.0/${sender.wabaId}/message_templates?name=${manifest.name}&fields=id,name,status,category,language,components&limit=100`, {headers: {Authorization: `Bearer ${sender.token}`}, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)});
  return r.ok && approvedVisaTemplate(await r.json());
}
/** The durable SQL claim is committed before any message POST; an uncertain POST is never retried. */
export async function deliverVisaNotice(context: VisaNoticeContext, phone: string, mediaId: string, ports: VisaDeliveryPorts) {
  const plan = buildVisaNoticePlan(context, phone, mediaId);
  const sender = await ports.sender(); if (!validVisaSender(sender)) return {state: 'setup_required' as const};
  const transport = ports.transport ?? fetch;
  try {if (!await checkVisaTemplate(sender, transport)) return {state: 'template_unverified' as const};}
  catch {return {state: 'deferred' as const};}
  const fresh = await ports.sender();
  if (!validVisaSender(fresh) || fresh.token !== sender.token) return {state: 'setup_required' as const};
  // Context+claim may each take 25s, POST 15s, and finish 25s. Never claim a
  // message when the invocation cannot finish this boundary within its budget.
  if (ports.deadline !== undefined && Date.now() + 95000 >= ports.deadline) return {state: 'deferred' as const};
  const payload = {...plan.payload, biz_opaque_callback_data: 'visa-issued:' + createHash('sha256').update(plan.key).digest('hex')};
  const payloadText = JSON.stringify(payload), hash = createHash('sha256').update(payloadText).digest('hex');
  try {if (!await ports.begin(plan.key, hash, payloadText)) return {state: 'deferred' as const};}
  catch {return {state: 'pending_reconciliation' as const};}
  let providerId: string;
  try {
    const r = await transport(`https://graph.facebook.com/v25.0/${sender.phoneId}/messages`, {method: 'POST', headers: {Authorization: `Bearer ${sender.token}`, 'Content-Type': 'application/json'}, body: payloadText, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)});
    const result=await whatsappSubmission(r,phone);
    if (result.state!=='accepted') throw Error('UNCONFIRMED');
    providerId=result.providerId;
  } catch {
    try {if(await ports.finish(plan.key, 'uncertain', null)) return {state:'uncertain' as const};}
    catch {/* The persisted sending claim prevents retries. */}
    return {state:'pending_reconciliation' as const};
  }
  try {return {state: await ports.finish(plan.key, 'accepted', providerId) ? 'accepted' as const : 'pending_reconciliation' as const};}
  catch {return {state: 'pending_reconciliation' as const};}
}
