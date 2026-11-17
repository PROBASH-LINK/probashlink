import 'server-only';
import {createHash} from 'node:crypto';
import {templateComponentsHash, approvedTakamolTemplateName} from '@/lib/takamol/delivery';
import {buildManualFingerNoticePlan, MANUAL_FINGER_TEMPLATE, type ManualFingerNoticeContext} from './notice-plan';
import templates from '@/lib/takamol/template-manifest.json';
const manifest = templates[MANUAL_FINGER_TEMPLATE];

export type ManualFingerSender = {enabled: true; company: 'alislah'; phoneId: string; wabaId: string; token: string; version: 'v25.0'};
export type ManualFingerDeliveryPorts = {
  sender: () => Promise<ManualFingerSender | null>;
  begin: (key: string, hash: string, payloadText: string) => Promise<boolean>;
  finish: (key: string, state: 'accepted' | 'uncertain', providerId: string | null) => Promise<boolean>;
  transport?: typeof fetch;
  /** Leave enough invocation time for claim, POST, and durable acknowledgement. */
  deadline?: number;
};
export const validManualFingerSender = (s: ManualFingerSender | null): s is ManualFingerSender => !!s && s.enabled === true && s.company === 'alislah' && s.phoneId === '1316430438228100' && s.wabaId === '1388377416316756' && s.version === 'v25.0' && typeof s.token === 'string' && s.token.length >= 20 && s.token.length <= 4096 && !/\s/.test(s.token);
export function approvedManualFingerTemplate(value: unknown) {
  return manifest.status === 'APPROVED' && templateComponentsHash(manifest.components) === manifest.componentsSha256 &&
    approvedTakamolTemplateName(value, MANUAL_FINGER_TEMPLATE, manifest.componentsSha256);
}
export async function checkManualFingerTemplate(sender: ManualFingerSender, transport: typeof fetch = fetch) {
  if (!validManualFingerSender(sender)) return false;
  const r = await transport(`https://graph.facebook.com/v25.0/${sender.wabaId}/message_templates?name=${MANUAL_FINGER_TEMPLATE}&fields=id,name,status,category,language,components&limit=100`, {headers: {Authorization: `Bearer ${sender.token}`}, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)});
  return r.ok && approvedManualFingerTemplate(await r.json());
}
/** The durable SQL claim is committed before any message POST; an uncertain POST is never retried. */
export async function deliverManualFingerNotice(context: ManualFingerNoticeContext, phone: string, mediaId: string, ports: ManualFingerDeliveryPorts) {
  const plan = buildManualFingerNoticePlan(context, phone, mediaId);
  const sender = await ports.sender(); if (!validManualFingerSender(sender)) return {state: 'setup_required' as const};
  const transport = ports.transport ?? fetch;
  try {if (!await checkManualFingerTemplate(sender, transport)) return {state: 'template_unverified' as const};}
  catch {return {state: 'deferred' as const};}
  const fresh = await ports.sender();
  if (!validManualFingerSender(fresh) || fresh.token !== sender.token) return {state: 'setup_required' as const};
  // Context+claim may each take 25s, POST 15s, and finish 25s. Never claim a
  // message when the invocation cannot finish this boundary within its budget.
  if (ports.deadline !== undefined && Date.now() + 95000 >= ports.deadline) return {state: 'deferred' as const};
  const payload = {...plan.payload, biz_opaque_callback_data: 'mofa-finger:' + createHash('sha256').update(plan.key).digest('hex')};
  const payloadText = JSON.stringify(payload), hash = createHash('sha256').update(payloadText).digest('hex');
  try {if (!await ports.begin(plan.key, hash, payloadText)) return {state: 'deferred' as const};}
  catch {return {state: 'pending_reconciliation' as const};}
  let providerId: string;
  try {
    const r = await transport(`https://graph.facebook.com/v25.0/${sender.phoneId}/messages`, {method: 'POST', headers: {Authorization: `Bearer ${sender.token}`, 'Content-Type': 'application/json'}, body: payloadText, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000)});
    if (!r.ok) throw Error('UNCONFIRMED');
    const data = await r.json(), id = data?.messages?.length === 1 ? data.messages[0]?.id : null;
    if (typeof id !== 'string' || !/^wamid\.[A-Za-z0-9+/=_-]{1,190}$/.test(id)) throw Error('UNCONFIRMED');
    providerId = id;
  } catch {
    try {await ports.finish(plan.key, 'uncertain', null);} catch {/* The persisted sending claim prevents retries. */}
    return {state: 'uncertain' as const};
  }
  try {return {state: await ports.finish(plan.key, 'accepted', providerId) ? 'accepted' as const : 'pending_reconciliation' as const};}
  catch {return {state: 'pending_reconciliation' as const};}
}
