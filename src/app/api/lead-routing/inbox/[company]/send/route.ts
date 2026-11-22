import {isCompanyId} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {projectRefs} from '@/lib/lead-routing/project-refs.mjs';
import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import {staffSendEnabled} from '@/lib/lead-routing/staff-send-gate';
export const dynamic='force-dynamic';

export async function POST(req:Request,{params}:{params:Promise<{company:string}>}){
 if(!staffSendEnabled(process.env))return new Response(null,{status:404,headers:privateHeaders});
 try{
  const {company}=await params;
  const central=centralCommunicationEnabled(process.env);
  if(central ? !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company) : !isCompanyId(company))throw new AccessError(404,'UNKNOWN_COMPANY');
  if(central && !(await import('@/lib/security/workspace-origin')).workspaceSameOrigin(req,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
  const input=await readJson(req,512);
  if(Object.keys(input).some(k=>k!=='id'&&k!=='requestId'&&k!=='channel')||(input.channel!==undefined&&(!central||input.channel!=='linked_whatsapp'))||typeof input.id!=='string'||
     !/^[1-9][0-9]{0,15}$/.test(input.id)||!Number.isSafeInteger(Number(input.id))||!isUuid(input.requestId))
    throw new AccessError(400,'INVALID_REPLY_REQUEST');
  const config=await authConfiguration();
  if(config.preview||config.url!==`https://${projectRefs.alislah}.supabase.co`)throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
  const actor=central?null:company==='alislah'?await requirePermission('portal.management',req):(isCompanyId(company) && company!=='alislah')?await requireCompanyAccess(company,req):null;
  if(actor && 'companyRole' in actor && actor.companyRole!=='staff')throw new AccessError(403,'ASSIGNED_STAFF_REQUIRED');
  const client=actor?.supabase??await (await import('@/utils/supabase/server')).createServerSupabase();
  const user=actor?.user??(await client.auth.getUser()).data.user;
  if(!user)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const {data:grants,error}=await client.rpc(central?'app_marketplace_staff_scope':'routing_my_scope',{p_agency:company,p_id:input.id,p_before:null});
  if(error)throw new AccessError(503,'ROUTING_UNAVAILABLE');
  if(!Array.isArray(grants)||grants.length!==1||grants[0].id!==input.id||grants[0].agency!==company)throw new AccessError(403,'ASSIGNED_STAFF_REQUIRED');
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError||!session||session.user.id!==user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  let endpoint='/functions/v1/ai-channel/routed-reply';
  if(central){
   const {data:owner,error:identityError}=await client.rpc('app_marketplace_reply_identity',{p_id:input.id});
   if(identityError||!owner||owner.subject!==user.id||owner.agency!==company)throw new AccessError(403,'ASSIGNED_STAFF_REQUIRED');
   if(input.channel==='linked_whatsapp'){
    if(owner.channel!=='website'&&owner.channel!=='messenger')throw new AccessError(400,'INVALID_REPLY_CHANNEL');
    endpoint='/functions/v1/marketplace-channel/staff-contact-send';
   }
   else if(owner.channel==='messenger')endpoint='/functions/v1/marketplace-channel/staff-page-send';
   else if(owner.channel==='whatsapp')endpoint='/functions/v1/marketplace-channel/staff-wa-send';
   // MAHMUDA's direct WhatsApp chats belong to its native Inbox. A missing
   // marketplace origin cannot authorize sending an assigned Inquiry via the legacy broker.
   else if(owner.channel!==null || company==='mahmuda')throw new AccessError(400,'INVALID_REPLY_CHANNEL');
  }
  // The existing Edge handler resolves the current destination intent, owner and recipient.
  // Any failure after this boundary is ambiguous. Never retry it from this broker.
  try{
   const r=await fetch(config.url+endpoint,{method:'POST',cache:'no-store',
    redirect:'error',signal:AbortSignal.timeout(30000),headers:{apikey:config.key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({id:Number(input.id),request_id:input.requestId})});
   if(r.ok && (await r.json()).state==='accepted')return Response.json({state:'accepted'},{headers:privateHeaders});
  }catch{/* The reply attempt ledger and subsequent receipts decide the result. */}
  return Response.json({state:'review'},{status:409,headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
