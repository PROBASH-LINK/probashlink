import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError,requirePermission,authenticationFailureStatus} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireLegacyWebsiteChannel} from '@/lib/companies/server-config';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {readBody,privateHeaders} from '@/lib/security/http';
import {mediaRange} from '@/lib/live-chat/media-range';
import {inspectWebsiteVoice} from '@/lib/live-chat/website-voice-format';

export const WEBSITE_VOICE_MAX=4_000_000;
export const websiteVoiceCookie=(company:CompanyId)=>company==='alislah'?'alislah-website-chat':`${company}-website-chat`;
export const websiteVoiceTokenHash=(token:string)=>createHash('sha256').update(token).digest('hex');
export const voiceUuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function websiteVoiceCompany(value:unknown):CompanyId{if(!isCompanyId(value))throw new AccessError(400,'INVALID_COMPANY');return value;}
export function validWebsiteVoice(bytes:Uint8Array,mime:string){
 return websiteVoiceMetadata(bytes,mime)!==null;
}
export const websiteVoiceMetadata=(bytes:Uint8Array,mime:string)=>mime==='audio/ogg'?inspectWebsiteVoice(bytes):null;
export async function websiteVoiceActor(request:Request,company:CompanyId){
 const actor=company==='alislah'?await requirePermission('portal.management',request):await requireCompanyAccess(company,request);
 const {data,error}=await actor.supabase.auth.getClaims();const claims=data?.claims;
 if(error){const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'INVALID_SESSION');}
 if(!claims||claims.sub!==actor.user.id||!voiceUuid(claims.session_id)||!['aal1','aal2'].includes(String(claims.aal)))throw new AccessError(401,'INVALID_SESSION');
 return {actor_id:actor.user.id,session_id:claims.session_id};
}
export async function websiteVoiceServer(company:CompanyId){
 requireLegacyWebsiteChannel(company);
 const config=await authConfiguration();const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(config.preview||config.url!==ownerPilotOrigin||!service)throw new AccessError(503,'WEBSITE_VOICE_UNAVAILABLE');
 const headers={apikey:service,Authorization:`Bearer ${service}`};
 const rpc=async(action:string,data:Record<string,unknown>,timeout=15000)=>{
  const response=await fetch(`${config.url}/rest/v1/rpc/app_customer_website_voice`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_company:company,p_action:action,p_data:data}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(timeout)});
  const value=await response.json();
  if(!response.ok){const code=value?.message;throw new AccessError(code==='NOT_AUTHORIZED'?403:code==='SESSION_EXPIRED'?401:['REQUEST_CONFLICT','WEBSITE_SESSION_EXPIRED'].includes(code)?409:code==='RATE_LIMITED'?429:503,['NOT_AUTHORIZED','SESSION_EXPIRED','WEBSITE_SESSION_EXPIRED','REQUEST_CONFLICT','RATE_LIMITED','MEDIA_UNAVAILABLE'].includes(code)?code:'WEBSITE_VOICE_UNAVAILABLE');}
  return value;
 };
 const storageUrl=(path:string,read=false)=>{
  if(typeof path!=='string'||!path.startsWith(company+'/')||!/^(alislah|thawabet|srp|mahmuda|ayman)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.ogg$/.test(path))throw new AccessError(503,'MEDIA_UNAVAILABLE');
  return `${config.url}/storage/v1/object/${read?'authenticated/':''}customer-website-voice/${path}`;
 };
 const read=async(path:string)=>{
  const response=await fetch(storageUrl(path,true),{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new AccessError(503,'MEDIA_UNAVAILABLE');
  if((response.headers.get('content-type')||'').split(';')[0]!=='audio/ogg')throw new AccessError(503,'MEDIA_UNAVAILABLE');
  return readBody(new Request('https://private.invalid',{method:'POST',headers:response.headers,body:response.body,duplex:'half'} as RequestInit),WEBSITE_VOICE_MAX);
 };
 const store=async(path:string,bytes:Uint8Array,sha256:string)=>{
  const response=await fetch(storageUrl(path),{method:'POST',headers:{...headers,'Content-Type':'audio/ogg','x-upsert':'false'},body:new Uint8Array(bytes),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!response.ok){
   // An interrupted upload may already exist. Never overwrite it; verify the
   // exact reserved bytes before completing this same request.
   if(response.status!==400&&response.status!==409)throw new AccessError(503,'SEND_OUTCOME_UNKNOWN');
   const existing=await read(path);
   if(createHash('sha256').update(existing).digest('hex')!==sha256)throw new AccessError(409,'REQUEST_CONFLICT');
  }
 };
 return {rpc,read,store};
}
export function websiteVoiceResponse(bytes:Uint8Array,range:string|null){
 const headers=new Headers({...privateHeaders,'Content-Type':'audio/ogg','Content-Disposition':'inline; filename="voice.ogg"','Content-Security-Policy':"default-src 'none'; sandbox",'Accept-Ranges':'bytes'}),part=mediaRange(range,bytes.length);
 if(part===false){headers.set('Content-Range',`bytes */${bytes.length}`);return new Response(null,{status:416,headers});}
 const body=part?new Uint8Array(bytes.subarray(part.start,part.end+1)):new Uint8Array(bytes);headers.set('Content-Length',String(body.length));
 if(part)headers.set('Content-Range',`bytes ${part.start}-${part.end}/${bytes.length}`);
 return new Response(body,{status:part?206:200,headers});
}
