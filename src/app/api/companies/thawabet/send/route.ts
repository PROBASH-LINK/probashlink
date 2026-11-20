import {nativeWhatsAppReply} from '@/lib/companies/native-whatsapp-reply';
import {isCentralCompanyInbox} from '@/lib/companies/inbox-readonly-mode';
import {companyProjectRefs} from '@/lib/companies/business-project';
import {isUuid} from '@/lib/security/policy';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export async function GET(request:Request){
 try{
  requireCompanyWorkspaces();
  const actor=await requireCompanyAccess(requestCompany(request),request);
  return await nativeWhatsAppReply(request,actor);
 }catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
 if(previewRuntime(process.env) || process.env.VERCEL_ENV==='preview' || process.env.APP_ENV==='localqa' ||
    process.env.PROBASHLINK_COMMUNICATION_DEMO==='true')return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(process.env.COMPANY_MESSAGING_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');
  const channel=new URL(request.url).searchParams.get('channel')||'whatsapp';if(!['whatsapp','messenger','website'].includes(channel))throw new AccessError(400,'INVALID_INPUT');
  if(channel==='whatsapp' && process.env[actor.company.toUpperCase()+'_INBOX_DATA_MODE']!==undefined)
    throw new AccessError(403,'COMPANY_DATA_WRITES_DISABLED');
  if(channel==='whatsapp' && isCentralCompanyInbox())return await nativeWhatsAppReply(request,actor);
  const raw=await request.text();if(raw.length>18000)throw new AccessError(400,'INVALID_INPUT');
  const business=await companyBusinessData(actor,request);
  if(channel==='website'){
   let payload;
   try {payload=JSON.parse(raw);} catch {throw new AccessError(400,'INVALID_INPUT');}
   if(!isUuid(payload?.conversationId)||!isUuid(payload?.requestId)||typeof payload?.body!=='string'||
      !payload.body.trim()||payload.body.trim().length>1900)throw new AccessError(400,'INVALID_INPUT');
   const service=process.env[actor.company.toUpperCase()+'_DATA_SERVICE_ROLE_KEY'];
   if(!service?.startsWith('sb_secret_')||service===process.env.SUPABASE_SERVICE_ROLE_KEY||
      Object.keys(companyProjectRefs).some(co=>co!==actor.company&&process.env[co.toUpperCase()+'_DATA_SERVICE_ROLE_KEY']===service)){
     throw new AccessError(503,'WEBSITE_REPLY_NOT_CONFIGURED');
   }
   const response=await fetch(business.origin+'/rest/v1/rpc/company_bound_website_reply',{
     method:'POST',headers:{apikey:service,'Content-Type':'application/json'},cache:'no-store',redirect:'error',
     signal:AbortSignal.timeout(15000),body:JSON.stringify({
       p_company:actor.company,p_project:companyProjectRefs[actor.company],p_actor:actor.user.id,p_role:actor.companyRole,
       p_scope:actor.profile.identityScope,p_staff:actor.profile.identityScope==='management'?actor.profile.masterStaffId:actor.profile.id,
       p_central_org:actor.profile.identityScope==='management'?actor.profile.organizationId:null,
       p_conversation:payload.conversationId,p_request:payload.requestId,p_text:payload.body,
     })
   });
   if(!response.ok)throw new AccessError(response.status===403?403:503,'WEBSITE_REPLY_UNAVAILABLE');
   const data=await response.json();
   if(data?.company!==actor.company||data.state!=='sent')throw new AccessError(503,'WEBSITE_REPLY_NOT_CONFIRMED');
   return Response.json(data,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  const response=await fetch(`${business.edgeUrl(channel)}/send`,{method:'POST',headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`,'Content-Type':'application/json'},body:raw,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  const data=await response.json();
  return Response.json(data,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
