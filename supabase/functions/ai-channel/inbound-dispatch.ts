import type { Incoming } from "./protocol.ts";

/** Persist every normalized message before the existing webhook acknowledges it. */
export async function dispatchIncoming(
  events: Incoming[],
  persist: (event: Incoming) => Promise<void>,
) {
  for (const event of events) await persist(event);
}

type PersistDecision = (data: Record<string, unknown>) => Promise<unknown>;

/** Enable the central dispatcher only after every serving instance supports the bridge.
 * Never fall back to legacy on errors or unknown decisions after it is installed. */
export async function routeBoundWhatsApp(
  event: Incoming,
  mode: string | undefined,
  bindings: {
    channel: string;
    account_id: string;
    enabled: boolean;
    verified_at: string;
    webhook_verified_at: string | null;
  }[],
  persist: PersistDecision,
  connect?: PersistDecision,
): Promise<boolean> {
  if (
    event.channel !== "whatsapp" ||
    event.account_id !== "1316430438228100" ||
    !mode
  )
    return false;
  if (mode !== "broker-v1") throw Error("UNKNOWN_ROUTING_MODE");
  if (
    !bindings.some(
      (b) =>
        b.channel === event.channel &&
        b.account_id === event.account_id &&
        b.enabled &&
        b.verified_at &&
        b.webhook_verified_at,
    )
  )
    throw Error("CHANNEL_NOT_READY");
  if (connect && /PL-CONNECT/i.test(event.text)) {
    const proof=event.message_type==='text' && !event.routing ? /^PL-CONNECT ([a-f0-9]{64})$/.exec(event.text.trim())?.[1] : undefined;
    const result=await connect({p_account:event.account_id,p_event:event.event_id,p_recipient:event.peer,p_at:event.event_time,p_token:proof||''});
    if(result!=='central' && result!=='legacy')throw Error('CONTACT_CONSENT_NOT_PERSISTED');
    return true;
  }
  const content = {
    text: event.text,
    type: event.message_type || "text",
    ...(event.routing ? { routing: event.routing } : {}),
    ...(event.media ? { media: event.media } : {}),
  };
  const decision = await persist({
    p_account: event.account_id,
    p_event: event.event_id,
    p_recipient: event.peer,
    p_at: event.event_time,
    p_content: content,
  });
  if (decision !== "legacy" && decision !== "central")
    throw Error("INVALID_ROUTING_DECISION");
  return decision === "central";
}

/** The legacy parsers bound messages and shared-number receipts. Official receipts
 * use the signed request's byte limit and can be processed past those windows. */
export function validateBoundEnvelope(body: unknown, mode: string | undefined): boolean {
  if (!mode || !body || typeof body !== "object" || !("object" in body)
      || body.object !== "whatsapp_business_account" || !("entry" in body) || !Array.isArray(body.entry)) return false;
  let relevant = false;
  let outsideParserBounds = false;
  let messages = 0;
  let otherReceipts = 0;
  for (const [entryIndex, entry] of body.entry.entries()) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const [changeIndex, change] of entry.changes.entries()) {
      const value = change?.value;
      const official = change?.field === "messages" && value?.metadata?.phone_number_id === verifiedPhoneAccount;
      if (entryIndex >= 50 || changeIndex >= 100) {
        const receiptOnly = official && Array.isArray(value.statuses)
          && (!("messages" in value) || (Array.isArray(value.messages) && !value.messages.length))
          && Object.keys(value).every(key => ["messaging_product", "metadata", "statuses", "messages", "contacts"].includes(key));
        if (!receiptOnly) outsideParserBounds = true;
      }
      if (change?.field !== "messages") continue;
      if (Array.isArray(value?.messages)) messages += value.messages.length;
      if (!official) {
        if (Array.isArray(value?.statuses)) otherReceipts += value.statuses.length;
        continue;
      }
      relevant = true;
      if (entry.id !== verifiedBusiness || value.messaging_product !== "whatsapp" || mode !== "broker-v1")
        throw Error("UNVERIFIED_ROUTING_ENVELOPE");
    }
  }
  if (relevant && (outsideParserBounds || messages > 100 || otherReceipts > 100)) throw Error("ROUTING_BATCH_EXCEEDS_LIMIT");
  return relevant;
}

const verifiedPhoneAccount = '1316430438228100';
const verifiedBusiness = '1388377416316756';
const object = (value:unknown):Record<string,unknown> =>
  value!==null && typeof value==='object' && !Array.isArray(value) ? value as Record<string,unknown> : {};
const items = (value:unknown):unknown[] => Array.isArray(value) ? value : [];
const businessIdentityKeys = ['user_id','bsuid','from_user_id','recipient_user_id','business_scoped_user_id','parent_user_id'];
const hasBusinessIdentity = (value:unknown) => businessIdentityKeys.some(k=>Object.hasOwn(object(value),k));

function isMatchedTextSender(row:Record<string,unknown>, contacts:unknown[]):boolean {
  if (row.type !== 'text' || contacts.length !== 1 || typeof row.from !== 'string' || !/^[1-9][0-9]{4,14}$/.test(row.from)) return false;
  const contact = object(contacts[0]);
  const scopedId = row.from_user_id;
  if (contact.wa_id !== row.from || typeof scopedId !== 'string' || !/^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/.test(scopedId) || contact.user_id !== scopedId) return false;
  const extraIdentity = (value:Record<string,unknown>, allowed:string) =>
    Object.keys(value).some(key => key !== allowed && /(?:^|_)(?:bsuid|user_id)$/.test(key));
  return !extraIdentity(row, 'from_user_id') && !extraIdentity(contact, 'user_id');
}

/** Run only after signature, WABA/account and active channel checks. Never coerce a scoped identifier into a phone address. */
export async function holdUnresolvedWhatsAppIdentities(body:unknown, persist:PersistDecision):Promise<unknown> {
  const root=object(body);
  if (root.object!=='whatsapp_business_account' || !Array.isArray(root.entry)) return body;
  let dirty=false;
  const entries=[];
  for(const entryValue of root.entry){
    const entry=object(entryValue);
    if(entry.id!==verifiedBusiness || !Array.isArray(entry.changes)){ entries.push(entryValue); continue; }
    const changes=[];
    for(const changeValue of entry.changes){
      const change=object(changeValue), value=object(change.value);
      if(change.field!=='messages'||value.messaging_product!=='whatsapp'||object(value.metadata).phone_number_id!==verifiedPhoneAccount){
        changes.push(changeValue);continue;
      }
      const next={...value};
      for(const key of ['messages','statuses'] as const){
        if(!Array.isArray(value[key]))continue;
        const kept=[];
        for(const rowValue of items(value[key])){
          const row=object(rowValue);
          const peer=key==='messages'?row.from:row.recipient_id;
          const contacts=key==='messages'?items(value.contacts):[];
          // A contacts array that cannot be unambiguously associated with its message is not an identity bridge.
          const hasScopedIdentity=hasBusinessIdentity(row) || contacts.some(hasBusinessIdentity);
          const uncertain=typeof peer!=='string' || !/^\d{5,30}$/.test(peer) ||
            (hasScopedIdentity && !(key==='messages' && isMatchedTextSender(row,contacts))) ||
            (contacts.length>0 && !contacts.some(contact=>object(contact).wa_id===peer));
          if(!uncertain){kept.push(rowValue);continue;}
          if(typeof row.id!=='string' || !row.id || row.id.length>500)throw Error('UNRESOLVED_PROVIDER_EVENT');
          const id=key==='messages'?row.id:`${row.id}:${row.status}:${row.timestamp}`;
          const ok=await persist({p_business:verifiedBusiness,p_account:verifiedPhoneAccount,p_event:id,
            p_kind:key==='messages'?'message':'receipt',p_payload:/PL-CONNECT/i.test(JSON.stringify(row))?{event:{id:row.id,type:'contact_request',timestamp:row.timestamp},identity_held:true}:{event:row,contacts}});
          if(ok!==true)throw Error('UNRESOLVED_IDENTITY_NOT_SAVED');
          dirty=true;
        }
        next[key]=kept;
      }
      changes.push({...change,value:next});
    }
    entries.push({...entry,changes});
  }
  return dirty?{...root,entry:entries}:body;
}
