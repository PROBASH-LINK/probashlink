import 'server-only';
import {callPushData,callPushTtl,isCallPush} from './call-push';
import {createPrivateKey,sign} from 'node:crypto';
import {connect} from 'node:http2';
import {notificationPreview,safeNotificationPath,safeLeadNotificationPath,safeNoticeNotificationPath} from './policy';
export type PushJob={id:number;user_id:string;company:import('@/lib/companies/catalog').CompanyId;conversation:string|null;lead_id?:string|null;notice_id?:string|null;event_id?:string;event_at?:string;preview?:string|null;platform:'android'|'ios';token:string};
export type PushResult={state:'sent'|'failed'|'review'|'retry';providerId?:string;retryAfterSeconds?:number;httpStatus?:number;errorCode?:string};
const fcmCodes=new Set(['UNSPECIFIED_ERROR','INVALID_ARGUMENT','UNREGISTERED','SENDER_ID_MISMATCH','QUOTA_EXCEEDED','UNAVAILABLE','INTERNAL','THIRD_PARTY_AUTH_ERROR']);
const rpcCodes=new Set(['INVALID_ARGUMENT','UNAUTHENTICATED','PERMISSION_DENIED','NOT_FOUND','RESOURCE_EXHAUSTED','UNAVAILABLE','INTERNAL','UNKNOWN','DEADLINE_EXCEEDED','FAILED_PRECONDITION']);
// Never retain provider prose, field violations, tokens, or arbitrary status strings.
export async function fcmErrorCode(response:Response):Promise<string|undefined>{
 const reader=response.body?.getReader();if(!reader)return;
 let text='',bytes=0;const decoder=new TextDecoder();
 try{
  for(;;){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>8192){void reader.cancel().catch(()=>{});return;}text+=decoder.decode(chunk.value,{stream:true});}
  text+=decoder.decode();const value=JSON.parse(text),error=value?.error;
  if(Array.isArray(error?.details))for(const detail of error.details){
   if(detail?.['@type']==='type.googleapis.com/google.firebase.fcm.v1.FcmError'&&fcmCodes.has(detail.errorCode))return `FCM_${detail.errorCode}`;
  }
  if(typeof error?.status==='string'&&rpcCodes.has(error.status))return `RPC_${error.status}`;
 }catch{}finally{reader.releaseLock();}
}
function encode(value:unknown){return Buffer.from(JSON.stringify(value)).toString('base64url');}
export function pushData(job:PushJob):Record<string,string>{
 if(isCallPush(job))return callPushData(job);
 if(!Number.isSafeInteger(job.id)||job.id<1)throw Error('INVALID_PUSH_JOB');
 const lead=job.lead_id!=null,notice=job.notice_id!=null,valid=notice?safeNoticeNotificationPath(job.company,job.notice_id):lead?safeLeadNotificationPath(job.company,job.lead_id):safeNotificationPath(job.company,job.conversation);
 if(!valid||[job.lead_id,job.notice_id,job.conversation].filter(v=>v!=null).length!==1)throw Error('INVALID_PUSH_TARGET');
 const event_type=notice?'notice':job.event_id?.startsWith('followup:')?'followup':job.event_id?.startsWith('assignment:')||job.event_id?.startsWith('lead-assignment:')?'assignment':'message';
 const payload:Record<string,string>={user_id:job.user_id,company:job.company,event_id:`push:${job.id}`,event_type,target_type:notice?'notice':lead?'lead':'conversation',...(notice?{notice_id:job.notice_id!}:lead?{lead_id:job.lead_id!}:{conversation:job.conversation!})};
 if(job.event_at!==undefined){
  const timestamp=Date.parse(job.event_at);if(!Number.isSafeInteger(timestamp)||timestamp<1)throw Error('INVALID_PUSH_TIMESTAMP');
  payload.event_timestamp=String(timestamp);
 }
 const preview=event_type==='message'?notificationPreview(job.preview):null;if(preview)payload.preview=preview;
 return payload;
}
export function providerRejection(status:number,retryAfter:string|null,now=Date.now()):PushResult{
 if(status===429||status===503){
  const delay=retryAfter&&/^\d+$/.test(retryAfter)?Number(retryAfter):retryAfter?Math.ceil((Date.parse(retryAfter)-now)/1000):60;
  return {state:'retry',retryAfterSeconds:Number.isFinite(delay)?Math.max(60,Math.min(86400,delay)):60};
 }
 return {state:status>=500?'review':'failed'};
}
function fcmConfig(){
 const raw=process.env.MOBILE_FCM_SERVICE_ACCOUNT;if(!raw)throw Error('FCM_NOT_CONFIGURED');
 const value=JSON.parse(raw) as {project_id:string;client_email:string;private_key:string};
 if(value.project_id!==process.env.MOBILE_FCM_PROJECT_ID||!/^[a-z][a-z0-9-]{4,60}$/.test(value.project_id)||!value.client_email.endsWith('.iam.gserviceaccount.com'))throw Error('INVALID_FCM_CONFIG');
 return value;
}
export async function fcmBearer(){
 const config=fcmConfig(),now=Math.floor(Date.now()/1000);
 const body=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:config.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+600});
 const assertion=body+'.'+sign('RSA-SHA256',Buffer.from(body),createPrivateKey(config.private_key)).toString('base64url');
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
 const value=await response.json();if(!response.ok||typeof value.access_token!=='string')throw Error('FCM_AUTH_UNAVAILABLE');
 return {bearer:value.access_token,project:config.project_id};
}
export async function sendFCM(job:PushJob,credential:{bearer:string;project:string}):Promise<PushResult>{
 try{
  const data=pushData(job),ttl=isCallPush(job)?`${callPushTtl(data)}s`:'300s';
  const response=await fetch(`https://fcm.googleapis.com/v1/projects/${credential.project}/messages:send`,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${credential.bearer}`,'Content-Type':'application/json'},body:JSON.stringify({message:{token:job.token,data,android:{priority:'high',ttl}}})});
  // Different event types are never collapsed over each other; outbox and native IDs deduplicate.
  if(!response.ok){const errorCode=await fcmErrorCode(response);return {...providerRejection(response.status,response.headers.get('retry-after')),httpStatus:response.status,...(errorCode?{errorCode}:{})};}
  const result=await response.json();
  return typeof result.name==='string'?{state:'sent',providerId:result.name}:{state:'review'};
 }catch{return {state:'review'};}
}
export function apnsCredential(){
 const key=process.env.MOBILE_APNS_PRIVATE_KEY,keyId=process.env.MOBILE_APNS_KEY_ID,team=process.env.MOBILE_APNS_TEAM_ID;
 if(!key||!keyId||!team||!/^[A-Z0-9]{10}$/.test(keyId)||!/^[A-Z0-9]{10}$/.test(team)||process.env.MOBILE_APNS_TOPIC!=='com.probashlink.workspace')throw Error('APNS_NOT_CONFIGURED');
 const body=encode({alg:'ES256',kid:keyId})+'.'+encode({iss:team,iat:Math.floor(Date.now()/1000)});
 return body+'.'+sign('sha256',Buffer.from(body),{key:createPrivateKey(key),dsaEncoding:'ieee-p1363'}).toString('base64url');
}
export async function sendAPNs(job:PushJob,bearer:string):Promise<PushResult>{
 // The existing alert token is not a VoIP token; native iOS calling needs PushKit/CallKit separately.
 if(isCallPush(job))return {state:'failed'};
 const payload=pushData(job);
 return new Promise(resolve=>{
  let settled=false;const session=connect('https://api.push.apple.com');
  const finish=(result:PushResult)=>{if(settled)return;settled=true;clearTimeout(timer);session.destroy();resolve(result);};
  const timer=setTimeout(()=>finish({state:'review'}),8000);
  session.on('error',()=>finish({state:'review'}));
  const request=session.request({':method':'POST',':path':`/3/device/${job.token}`,authorization:`bearer ${bearer}`,'apns-topic':'com.probashlink.workspace','apns-push-type':'alert','apns-priority':'10','apns-expiration':String(Math.floor(Date.now()/1000)+300),'apns-collapse-id':`push:${job.id}`});
  request.on('error',()=>finish({state:'review'}));
  request.on('response',headers=>{const status=Number(headers[':status']);finish(status===200?{state:'sent',providerId:typeof headers['apns-id']==='string'?headers['apns-id']:undefined}:providerRejection(status,typeof headers['retry-after']==='string'?headers['retry-after']:null));});
  request.end(JSON.stringify({aps:{alert:{title:'ProbashLink',body:payload.event_type==='notice'?'A new company notice is available.':payload.event_type==='followup'?'A scheduled follow-up needs your attention.':payload.event_type==='assignment'?'New work has been assigned to you.':'A new message is available.'},sound:'default'},...payload}));
 });
}
