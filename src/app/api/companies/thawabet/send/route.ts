import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(process.env.COMPANY_MESSAGING_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');
  const raw=await request.text();if(raw.length>18000)throw new AccessError(400,'INVALID_INPUT');
  const channel=new URL(request.url).searchParams.get('channel')||'whatsapp';if(!['whatsapp','messenger','website'].includes(channel))throw new AccessError(400,'INVALID_INPUT');
  if(channel==='website'){
   const body=JSON.parse(raw);const service=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!service)throw new AccessError(503,'SERVER_NOT_CONFIGURED');
   const response=await fetch('https://qxuxaymcsrjpzjserwzd.supabase.co/rest/v1/rpc/app_customer_website_staff',{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify({p_company:actor.company,p_actor:actor.user.id,p_conversation:body.conversationId,p_request:body.requestId,p_text:body.body}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw new AccessError(response.status===403?403:503,'WEBSITE_REPLY_NOT_SENT');
   return Response.json(await response.json(),{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const response=await fetch(`${companyFunctionUrl(actor.company,channel)}/send`,{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:raw,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  const data=await response.json();
  return Response.json(data,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
