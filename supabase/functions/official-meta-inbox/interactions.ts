import { officialMetaAssets, type OfficialMetaEntry } from '../_shared/official-meta/ingress.ts';
import { callingPermission, parseCallEvents, validSdp } from '../ai-channel/calling-protocol.ts';

const record=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)
  ? value as Record<string,unknown> : {};
const facebookId=(v:unknown):v is string=>typeof v==='string'&&/^[0-9_]{5,100}$/.test(v);

export async function parseOfficialInteractions(entries:OfficialMetaEntry[]){
  const result:Record<string,unknown>[]=[];
  for(const entry of entries){
    if(entry.channel==='call'){
      const normalized=await parseCallEvents({object:'whatsapp_business_account',entry:[{
        id:officialMetaAssets.waba,changes:entry.events,
      }]},Date.now(),{phone:officialMetaAssets.phone,waba:officialMetaAssets.waba});
      for(const value of normalized)result.push({...value,surface:'call',account:entry.accountId,id:value.provider_id});
    }
    if(entry.channel!=='comment')continue;
    for(const event of entry.events){
      const value=record(event.value), actor=record(value.from).id;
      const action=value.verb;
      if(actor===officialMetaAssets.page||!facebookId(value.comment_id)||
        !['add','edit','edited','delete','remove'].includes(String(action)))continue;
      const state=action==='delete'||action==='remove'?'removed':action==='add'?'open':'edited';
      const observed=Number(event.time??value.created_time);
      if(!Number.isSafeInteger(observed)||observed<1||observed>(Date.now()+300000)/1000)continue;
      const body=typeof value.message==='string'?value.message.slice(0,8000):null;
      const post=facebookId(value.post_id)?value.post_id:null;
      const parent=facebookId(value.parent_id)?value.parent_id:null;
      const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder()
        .encode(JSON.stringify([value.comment_id,state,observed,post,parent,body])))),b=>b.toString(16).padStart(2,'0')).join('');
      result.push({surface:'comment',account:entry.accountId,id:value.comment_id,key,state,post,parent,body,
        timestamp:new Date(observed*1000).toISOString()});
    }
  }
  return result;
}

type Dispatch={surface:'comment';id:string;action:'reply';body:string}|{
  surface:'call';id:string;action:'accept'|'reject'|'terminate';sdp?:string
};

export async function dispatchOfficialInteraction(job:Dispatch,version:string,token:string,transport:typeof fetch=fetch){
  if(!/^v\d+\.\d+$/.test(version)||!token)throw Error('META_NOT_CONFIGURED');
  if(job.surface==='comment'&&!facebookId(job.id))throw Error('INVALID_COMMENT');
  if(job.surface==='call'&&(!/^wacid\.[A-Za-z0-9_+=/.-]{1,490}$/.test(job.id)||
    (job.action==='accept'&&!validSdp(job.sdp))))throw Error('INVALID_CALL');
  const path=job.surface==='comment'?job.id+'/comments':officialMetaAssets.phone+'/calls';
  const body=job.surface==='comment'?{message:job.body}:{
    messaging_product:'whatsapp',call_id:job.id,action:job.action,
    ...(job.action==='accept'?{session:{sdp_type:'answer',sdp:job.sdp}}:{}),
  };
  const response=await transport('https://graph.facebook.com/'+version+'/'+path,{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(6000),
  });
  if(!response.ok)throw Error('META_INTERACTION_NOT_CONFIRMED');
  const answer=record(await response.json());
  if(job.surface==='comment'?!facebookId(answer.id):answer.success!==true)throw Error('META_INTERACTION_NOT_CONFIRMED');
  return job.surface==='comment'?String(answer.id):null;
}

export function outboundCallingReady(input:{eligible:unknown;settings:unknown;permission:unknown}){
  return input.eligible===true&&record(input.settings).status==='ENABLED'&&callingPermission(input.permission,'start_call');
}

export async function readOfficialCallingPermission(peer:string,version:string,token:string,transport:typeof fetch=fetch){
  if(!/^[1-9][0-9]{7,14}$/.test(peer)||!/^v\d+\.\d+$/.test(version)||!token)
    throw Error('OUTBOUND_CALL_UNVERIFIED');
  const origin='https://graph.facebook.com/'+version+'/'+officialMetaAssets.phone;
  const options={headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(6000)} as const;
  const settings=await transport(origin+'/settings',options);
  if(!settings.ok)throw Error('CALLING_SETTINGS_UNAVAILABLE');
  const calling=record(record(await settings.json()).calling);
  if(calling.status!=='ENABLED')return {settings:calling,permission:null};
  const permission=await transport(origin+'/call_permissions?'+new URLSearchParams({user_wa_id:peer}),options);
  if(!permission.ok)throw Error('CUSTOMER_CALL_PERMISSION_UNAVAILABLE');
  return {settings:calling,permission:await permission.json()};
}

export async function startOfficialCall(input:{eligible:unknown;peer:string;sdp:string;key:string},
  version:string,token:string,transport:typeof fetch=fetch){
  if(input.eligible!==true||!/^v\d+\.\d+$/.test(version)||!token||
    !/^[1-9][0-9]{7,14}$/.test(input.peer)||!/^[0-9a-f-]{36}$/i.test(input.key)||!validSdp(input.sdp))
    throw Error('OUTBOUND_CALL_UNVERIFIED');
  const checks=await readOfficialCallingPermission(input.peer,version,token,transport);
  if(!outboundCallingReady({eligible:input.eligible,...checks}))throw Error('OUTBOUND_CALL_UNVERIFIED');
  const response=await transport('https://graph.facebook.com/'+version+'/'+officialMetaAssets.phone+'/calls',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',
    signal:AbortSignal.timeout(6000),body:JSON.stringify({messaging_product:'whatsapp',action:'connect',
      to:input.peer,session:{sdp_type:'offer',sdp:input.sdp},biz_opaque_callback_data:input.key}),
  });
  if(!response.ok)throw Error('META_INTERACTION_NOT_CONFIRMED');
  return response.json();
}
