import {PHONE,WABA,type CallEvent} from './calling-protocol.ts';
type Ingest=(event:CallEvent)=>Promise<unknown>;
/** Durable, signed ingestion selects the route. Human calls never consume AI bridge slots. */
export async function routeHumanCalls(events:CallEvent[],ingest:Ingest,rejectCapacity:(event:CallEvent)=>Promise<void>):Promise<CallEvent[]>{
 const bridge:CallEvent[]=[],overflow:CallEvent[]=[];
 for(const event of events){
  const result=await ingest(event) as {routing_mode?:unknown;reject_capacity?:unknown}|null;
  if(event.phone===PHONE&&event.waba===WABA&&event.kind==='connect'&&event.direction==='USER_INITIATED'){
   if(result?.reject_capacity===true){overflow.push(event);continue;}
   if(result?.routing_mode==='staff')continue;
  }
  // Terminations must still reach an AI call established before routing changed.
  bridge.push(event);
 }
 for(let i=0;i<overflow.length;i+=4){
  const settled=await Promise.allSettled(overflow.slice(i,i+4).map(rejectCapacity));
  if(settled.some(result=>result.status==='rejected'))throw Error('HUMAN_CAPACITY_REJECT_UNCERTAIN');
 }
 return bridge;
}

/** Exact existing Meta phone and validated call ID, never a client-selected destination. */
export async function rejectHumanCapacity(event:CallEvent,token:string,transport:typeof fetch=fetch):Promise<void>{
 if(event.phone!==PHONE||event.waba!==WABA||event.kind!=='connect'||event.direction!=='USER_INITIATED'||typeof event.provider_id!=='string'||!/^wacid\.[A-Za-z0-9_+=/.-]{1,490}$/.test(event.provider_id)||!token)throw Error('HUMAN_CAPACITY_REJECT_NOT_READY');
 const response=await transport(`https://graph.facebook.com/v24.0/${PHONE}/calls`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',call_id:event.provider_id,action:'reject'}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4000)});
 // The webhook is acknowledged only after a definitive provider success. A replay
 // repeats this safe call-ID rejection; it cannot start a call or expose audio.
 const text=await response.text();
 if(text.length>65536)throw Error('HUMAN_CAPACITY_REJECT_UNCERTAIN');
 let result;try{result=JSON.parse(text);}catch{throw Error('HUMAN_CAPACITY_REJECT_UNCERTAIN');}
 if(!response.ok||result?.success!==true)throw Error('HUMAN_CAPACITY_REJECT_UNCERTAIN');
}
