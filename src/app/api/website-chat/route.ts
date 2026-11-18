import {websiteIntakeDestination} from '@/lib/companies/website-intake-destination';
import {randomBytes} from 'node:crypto';
import {cookies} from 'next/headers';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {readJson} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {publicRequestCompany,publicChatOrigin} from '@/lib/companies/public-chat-company';
import {companyServices} from '@/lib/companies/catalog';
import {requireLegacyWebsiteChannel} from '@/lib/companies/server-config';
import {websiteVoiceServer,websiteVoiceTokenHash} from '@/lib/live-chat/website-voice-server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  if(!publicChatOrigin(request))return Response.json({error:'INVALID_ORIGIN'},{status:403});
  const body=await readJson(request,6000);const company=publicRequestCompany(request,body.company);
  if(!company||!['read','message','lead','intake'].includes(String(body.action))||(body.action==='intake'&&!['mahmuda','ayman'].includes(company)))return Response.json({error:'INVALID_ACTION'},{status:400});
  const destination=body.action==='intake'&&(company==='mahmuda'||company==='ayman')?websiteIntakeDestination(company):null;
  if(!destination)requireLegacyWebsiteChannel(company);
  const service=destination?.key||process.env.SUPABASE_SERVICE_ROLE_KEY;if(!service)return Response.json({error:'CHAT_UNAVAILABLE'},{status:503});
  const jar=await cookies();const name=company==='alislah'?'alislah-website-chat':`${company}-website-chat`;
  const existing=jar.get(name)?.value;const valid=existing&&/^[a-f0-9]{64}$/.test(existing);const token=valid?existing:randomBytes(32).toString('hex');
  const origin=destination?null:(await authConfiguration()).url;
  if(!destination&&origin!==ownerPilotOrigin)return Response.json({error:'CHAT_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
  const endpoint=company==='alislah'?'ai-channel':`${companyServices[company].functionPrefix}-ai`;
  if(body.action==='intake'){
   const headers:Record<string,string>={apikey:service,'Content-Type':'application/json'};
   if(!service.startsWith('sb_secret_'))headers.Authorization='Bearer '+service;
   const args={p_request_id:body.request_id,p_token_hash:websiteVoiceTokenHash(token),p_name:body.name,p_mobile:body.mobile,p_text:body.text,p_consent:body.consent,p_kind:body.kind};
   const response=await fetch(destination?.url??(origin+'/rest/v1/rpc/app_'+company+'_website_intake'),{method:'POST',headers,
    body:JSON.stringify(destination?{p_project:destination.ref,p_company:company,...args}:args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
   const data=await response.json();
   const accepted=response.ok&&data.success===true&&data.company===company&&data.receipt_id===body.request_id&&['assigned','pending'].includes(data.routing_state)&&
    (data.routing_state!=='assigned'||(data.has_lead===true&&data.has_assignee===true));
   if(accepted&&!valid)jar.set(name,token,{httpOnly:true,secure:true,sameSite:'strict',path:'/api/website-chat',maxAge:86400*7});
   const status=accepted?200:data.code==='PT409'?409:data.code==='PT429'?429:data.code==='22023'||data.code==='22P02'?400:503;
   return Response.json(accepted?{success:true,company,receipt_id:data.receipt_id,has_lead:data.has_lead===true,has_assignee:data.has_assignee===true,routing_state:data.routing_state}:{error:status===400?'INVALID_CONTACT_OR_CONSENT':status===409?'REQUEST_REVIEW_REQUIRED':status===429?'RATE_LIMITED':'CHAT_UNAVAILABLE'},{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  const response=await fetch(`${origin}/functions/v1/${endpoint}/website`,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify({action:body.action,request_id:body.request_id,text:body.text,name:body.name,mobile:body.mobile,consent:body.consent,token}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(65000)});
  const data=await response.json();
  let voiceIds=new Set<string>(),voiceUnavailable=false;
  if(response.ok&&process.env.WEBSITE_CHAT_VOICE_ENABLED==='true'&&Array.isArray(data.messages)&&data.messages.some((message:{content?:string})=>message.content==='[audio]')){
   try{
    const voice=await websiteVoiceServer(company);const rows=await voice.rpc('history',{token:websiteVoiceTokenHash(token)},2000);
    voiceIds=new Set((Array.isArray(rows)?rows:[]).map((row:{id:string})=>row.id));
   }catch{voiceUnavailable=true;} // Optional playback must not change an accepted text result or its session cookie.
  }
  const messages=Array.isArray(data.messages)?data.messages.map((message:{id:string;content:string;sender_type:string;created_at:string})=>({id:message.id,content:message.content,sender_type:message.sender_type,created_at:message.created_at,...(voiceIds.has(message.id)?{message_type:'audio',audio_source:`/api/website-chat/media/${encodeURIComponent(message.id)}?company=${company}`}:{})})):[];
  // Do not expose worker IDs, staff usernames, lead IDs or private context to a public visitor.
  const publicResult=response.ok?{success:data.success===true,company,messages,is_ai_active:data.is_ai_active===true,has_assignee:Boolean(data.assigned_staff),has_lead:Boolean(data.lead_id),...(voiceUnavailable?{voice_unavailable:true}:{})}:{error:typeof data.error==='string'?data.error:'CHAT_UNAVAILABLE'};
  if(response.ok&&!valid)jar.set(name,token,{httpOnly:true,secure:true,sameSite:'strict',path:'/api/website-chat',maxAge:86400*7});
  return Response.json(publicResult,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch{return Response.json({error:'CHAT_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
