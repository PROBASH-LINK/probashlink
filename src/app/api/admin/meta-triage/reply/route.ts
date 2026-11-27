import {metaTriageWritesEnabled} from '@/lib/lead-routing/agency-intake-policy';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';
export const dynamic='force-dynamic';

/** Queue the approved country/job question only. No caller-controlled phone, text,
 * organization or sender; the current Master session invokes the protected RPC. */
export async function POST(request:Request){
 try{
  const config=await authConfiguration();
  if(config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
  if(config.preview||!metaTriageWritesEnabled())throw new AccessError(403,'PREVIEW_READ_ONLY');
  const master=await requireMasterOwner(request);
  const body=await readJson(request,1024);
  if(Object.keys(body).some(key=>!['id','thread','requestId'].includes(key))||typeof body.id!=='string'||
   !/^[1-9]\d{0,18}$/.test(body.id)||BigInt(body.id)>9223372036854775807n||!isUuid(body.thread)||!isUuid(body.requestId))
   throw new AccessError(400,'INVALID_MASTER_REPLY');
  const {data,error}=await master.supabase.rpc('app_master_official_whatsapp_reply',{
   p_org:master.organizationId,p_inquiry:body.id,p_thread:body.thread,p_key:body.requestId,
  });
  if(error){
   if(error.code==='42501')throw new AccessError(403,'MASTER_REPLY_DENIED');
   if(error.code==='22023')throw new AccessError(error.message==='REPLY_WINDOW_CLOSED'?409:400,
    error.message==='REPLY_WINDOW_CLOSED'?'REPLY_WINDOW_CLOSED':'INVALID_MASTER_REPLY');
   if(['23505','55000','40001'].includes(error.code??''))throw new AccessError(409,'MASTER_REPLY_REVIEW_REQUIRED');
   throw new AccessError(503,error.code==='PGRST202'?'MASTER_REPLY_BACKEND_NOT_DEPLOYED':'MASTER_REPLY_UNAVAILABLE');
  }
  if(!data||data.requestId!==body.requestId||data.inquiry!==body.id||data.thread!==body.thread||
   !['queued','sending','accepted','failed','uncertain'].includes(data.state)||
   (data.providerId!==null&&(typeof data.providerId!=='string'||!data.providerId.length||data.providerId.length>500))||
   (data.state==='accepted'&&!data.providerId))throw new AccessError(503,'MASTER_REPLY_UNAVAILABLE');
  // A queued/uncertain result never claims delivery. Reusing requestId polls the
  // same ledger item; no worker-wide dispatch or application retry is invoked here.
  return Response.json({requestId:data.requestId,inquiry:data.inquiry,thread:data.thread,state:data.state,providerId:data.providerId},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}