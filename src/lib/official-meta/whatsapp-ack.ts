// Mirror of supabase/functions/_shared/official-meta/whatsapp-ack.ts for the Next.js app: .vercelignore excludes /supabase,
// so the app cannot import from there on Vercel. Keep both copies identical (release fix, 27 Nov 2026).
type Submission =
  | {state:'accepted'; providerId:string}
  | {state:'rate_limited' | 'rejected' | 'uncertain'};

const object = (value:unknown):Record<string,unknown>|null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : null;

/** An acknowledgement only proves provider acceptance. Delivery comes from signed receipts. */
export function acceptedWhatsAppId(value:unknown, recipient:string, requireContact=false):string|null {
  const result=object(value);
  if(!result||!/^\d{5,30}$/.test(recipient))return null;
  const contacts=result.contacts;
  const contactMatches=contacts===undefined
    ? !requireContact
    : Array.isArray(contacts) && contacts.length===1 && object(contacts[0])?.wa_id===recipient;
  const id=Array.isArray(result.messages) && result.messages.length===1 ? object(result.messages[0])?.id : null;
  return result.error===undefined && contactMatches && typeof id==='string' && /^wamid\.[A-Za-z0-9+/=_-]{1,250}$/.test(id) ? id:null;
}

export async function whatsappSubmission(response:Response, recipient:string, requireContact=false):Promise<Submission> {
  const result=object(await response.json().catch(()=>null));
  if (!result || !/^\d{5,30}$/.test(recipient)) return {state:'uncertain'};
  if(response.ok){
    const providerId=acceptedWhatsAppId(result,recipient,requireContact);
    return providerId?{state:'accepted',providerId}:{state:'uncertain'};
  }
  // Conflicting outputs cannot establish that Meta refused the message.
  if (result.messages !== undefined || response.status < 400 || response.status >= 500 || response.status===408) return {state:'uncertain'};
  const error=object(result.error);
  if (!error || typeof error.code!=='number' || !Number.isSafeInteger(error.code) || error.code<0) return {state:'uncertain'};
  if (response.status===429 && error.code===130429) return {state:'rate_limited'};
  return response.status===429 || error.is_transient===true ? {state:'uncertain'} : {state:'rejected'};
}
