type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const arr=(v:unknown)=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==='string'?v:'';
export const PHONE='1316430438228100', WABA='1388377416316756';
export function validSdp(v:unknown):v is string {
 return typeof v==='string'&&v.length>=20&&v.length<=65536&&/^v=0\r?\n/.test(v)&&/^m=audio /m.test(v)&&!/^m=(?!audio )/m.test(v)&&/^a=fingerprint:sha-256 /im.test(v)&&/^a=ice-ufrag:/m.test(v)&&/^a=ice-pwd:/m.test(v)&&!v.includes('\0');
}
export type CallEvent=Record<string,string|number>;
/** Signature is verified before this parser is called. Bind both WABA and sender. */
export async function parseCallEvents(raw:unknown,now=Date.now(),binding={phone:PHONE,waba:WABA}):Promise<CallEvent[]>{
 const root=obj(raw),events:CallEvent[]=[];if(root.object!=='whatsapp_business_account')return events;
 for(const ev of arr(root.entry).slice(0,50)){
  const entry=obj(ev);if(entry.id!==binding.waba)continue;
  for(const cv of arr(entry.changes).slice(0,100)){
   const change=obj(cv),value=obj(change.value);if(change.field!=='calls'||obj(value.metadata).phone_number_id!==binding.phone)continue;
   for(const item of [...arr(value.calls),...arr(value.statuses)].slice(0,100)){
    const c=obj(item),provider=str(c.id),time=Number(c.timestamp)*1000,kind=str(c.event)||str(c.status).toUpperCase();
    if(!/^wacid\.[A-Za-z0-9_+=/.-]{1,490}$/.test(provider)||!['connect','terminate','RINGING','ACCEPTED','REJECTED'].includes(kind)||!Number.isFinite(time)||time>now+300000||time<now-30*86400000)continue;
    const session=obj(c.session),sdp=str(session.sdp)||str(obj(obj(c.connection).webrtc).sdp);
    // Official inbound connect examples omit direction: only an SDP offer can infer inbound.
    const direction=['USER_INITIATED','BUSINESS_INITIATED'].includes(str(c.direction))?str(c.direction):kind==='connect'&&session.sdp_type==='offer'?'USER_INITIATED':'BUSINESS_INITIATED';
    if(kind==='connect'&&(!validSdp(sdp)||session.sdp_type!==(direction==='USER_INITIATED'?'offer':'answer')))continue;
    const peer=direction==='USER_INITIATED'?str(c.from)||str(c.from_user_id):str(c.to)||str(c.to_user_id)||str(c.recipient_id)||str(c.recipient_user_id);
    if(!/^(?:[1-9][0-9]{7,14}|[A-Z]{2}\.[\w.-]{1,90})$/.test(peer))continue;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${provider}|${kind}|${time}|${sdp}`));
    const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    const e:CallEvent={phone:binding.phone,waba:binding.waba,key,provider_id:provider,kind,peer,direction,timestamp:new Date(time).toISOString(),status:str(c.status).toUpperCase()};
    if(sdp)e.sdp=sdp;
    if(/^[0-9a-f-]{36}$/.test(str(c.biz_opaque_callback_data)))e.opaque=str(c.biz_opaque_callback_data);
    if(Number.isFinite(Number(c.start_time))&&Number(c.start_time)>0)e.start=new Date(Number(c.start_time)*1000).toISOString();
    if(kind==='terminate')e.duration=Math.max(0,Math.min(86400,Number(c.duration)||0));
    events.push(e);
   }
  }
 }
 return events;
}
export function callingPermission(raw:unknown,action:'start_call'|'send_call_permission_request') {
 const r=obj(raw);return arr(r.actions).some(a=>obj(a).action_name===action&&obj(a).can_perform_action===true);
}




