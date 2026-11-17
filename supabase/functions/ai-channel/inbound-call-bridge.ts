import {PHONE,WABA,type CallEvent} from './calling-protocol.ts';
type Env=(name:string)=>string|undefined;
/** Called only after Meta's raw-body HMAC and durable existing call ingestion.
 * ACK is gated on the bridge's durable inbox, never on WebRTC negotiation. */
export async function forwardInboundCalls(events:CallEvent[],env:Env,transport:typeof fetch=fetch){
 if(env('ALISLAH_AI_CALLS_ENABLED')!=='true')return;
 const testPeer=env('ALISLAH_CALL_TEST_PEER')||'';
 // Optional controlled rollout: exact canonical E.164 digits, never normalization
 // or a permissive fallback for a mistyped nonempty value. Gate hangups too.
 if(testPeer&&!/^[1-9][0-9]{7,14}$/.test(testPeer))throw Error('CALL_BRIDGE_TEST_PEER_INVALID');
 const incoming=events.filter(e=>e.phone===PHONE&&e.waba===WABA&&(!testPeer||e.peer===testPeer)&&((e.kind==='connect'&&e.direction==='USER_INITIATED')||e.kind==='terminate'));
 if(!incoming.length)return;
 const rawUrl=env('ALISLAH_CALL_BRIDGE_URL'),secret=env('ALISLAH_CALL_BRIDGE_SECRET');
 if(!rawUrl||!secret||secret.length<32)throw Error('CALL_BRIDGE_NOT_CONFIGURED');
 const url=new URL(rawUrl);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/v1/events')throw Error('CALL_BRIDGE_NOT_CONFIGURED');
 for(const event of incoming){
  // No access token, Meta app secret, message content or audio files leave this function.
  const body=JSON.stringify(event),timestamp=Math.floor(Date.now()/1000).toString();
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}\n${body}`));
  const hex=Array.from(new Uint8Array(signature),v=>v.toString(16).padStart(2,'0')).join('');
  const response=await transport(url.href,{method:'POST',headers:{'Content-Type':'application/json','X-Bridge-Timestamp':timestamp,'X-Bridge-Signature':`sha256=${hex}`},body,redirect:'error',signal:AbortSignal.timeout(4000)});
  await response.body?.cancel();
  if(response.status!==202)throw Error('CALL_BRIDGE_UNAVAILABLE');
 }
}
