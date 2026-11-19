import { parseMessengerReceipts } from '../ai-channel/messenger-receipts.ts';
export const officialPage = '1444015505466912';

type Data = Record<string, unknown>;
const record = (v: unknown): Data => v && typeof v === 'object' && !Array.isArray(v) ? v as Data : {};
const digits = (v: unknown): v is string => typeof v === 'string' && /^\d{5,30}$/.test(v);

/** Process signed private Messenger events from the dedicated official Page callback. */
export async function receiveMarketplacePage(body: unknown, page: string | undefined,
  persist: (args: Data) => Promise<unknown>, receipt: (args:Data)=>Promise<unknown>, now = Date.now()): Promise<void> {
  const root = record(body);
  if (page !== officialPage || root.object !== 'page' || !Array.isArray(root.entry)) throw Error('CENTRAL_PAGE_CONFLICT');
  for (const entry of root.entry) {
    const data = record(entry);
    if (data.id !== page) throw Error('CENTRAL_PAGE_CONFLICT');
    if (!Array.isArray(data.messaging)) continue;
    for (const raw of data.messaging) {
      const item = record(raw), message = record(item.message), postback = record(item.postback);
      if (item.delivery || item.read) {
        const events=parseMessengerReceipts({object:'page',entry:[{id:page,messaging:[item]}]},[{channel:'facebook_1',account_id:page,enabled:true,verified_at:'signed',webhook_verified_at:'signed'}],now);
        if (!events.length) throw Error('UNRESOLVED_PAGE_RECEIPT');
        for(const e of events)for(const mid of e.provider_ids||[null])await receipt({p_channel:'messenger',p_account:page,p_peer:e.peer,p_provider:mid,p_status:e.receipt_kind==='read'?'read':'delivered',p_at:e.event_time,p_key:null});
        continue;
      }
      if ((!item.message && !item.postback) || message.is_echo === true || record(item.recipient).id !== page) continue;
      const peer = record(item.sender).id, mid = message.mid || postback.mid;
      const time = item.timestamp;
      if (!digits(peer) || typeof time !== 'number' || !Number.isSafeInteger(time) || time < 946684800000 || time > now + 300000) throw Error('INVALID_PAGE_EVENT');
      let id = mid;
      if (!id && item.postback && typeof postback.payload === 'string') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([page,peer,time,postback.payload])));
        id = 'postback:' + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
      }
      if (typeof id !== 'string' || !id || id.length > 500) throw Error('INVALID_PAGE_EVENT');
      const attachments = Array.isArray(message.attachments) && message.attachments.length > 0;
      const value = message.text ?? postback.title ?? (attachments ? '[Attachment]' : '[Messenger message]');
      if (typeof value !== 'string' || !value.trim() || value.length > 4000) throw Error('INVALID_PAGE_MESSAGE');
      const content = {type: attachments ? 'attachment' : item.postback ? 'postback' : 'text', text: /PL-CONNECT/i.test(value)?'[Contact proof omitted]':value,
        ...((message.reply_to || item.referral || postback.referral) ? {contextual:true} : {})};
      const decision = await persist({p_page:page,p_peer:peer,p_event:id,p_at:new Date(time).toISOString(),p_content:content});
      if (decision !== 'central') throw Error('PAGE_INGRESS_UNAVAILABLE');
    }
  }
}
