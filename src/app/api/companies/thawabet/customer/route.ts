import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {verifiedCompanyRelatedLeads} from '@/lib/companies/chat-context';
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(request.method==='POST'&&process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const query=new URLSearchParams({view:'customer'});if(request.method==='GET')query.set('id',new URL(request.url).searchParams.get('id')||'');
  if(request.method==='GET'&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(query.get('id')||''))throw new AccessError(400,'INVALID_CONVERSATION');
  const body=request.method==='POST'?await request.text():undefined;if(body&&body.length>10000)throw new AccessError(400,'INVALID_INPUT');
  const response=await fetch(`${companyFunctionUrl(actor.company,'workspace')}?${query}`,{method:request.method,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  if(request.method==='GET'&&response.ok){
   const value=await response.json(),conversation=query.get('id')||'';
   let relatedLeadsAvailable=false,previousLeads=value.previousLeads;
   try{
    const extras=await fetch(`${companyFunctionUrl(actor.company,'workspace')}?${new URLSearchParams({view:'chat-context',conversation})}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
    if(extras.ok){previousLeads=verifiedCompanyRelatedLeads(await extras.json(),actor.company,conversation);relatedLeadsAvailable=true;}
   }catch{/* Existing customer/lead details stay usable while the optional read is unavailable. */}
   return Response.json({...value,previousLeads,relatedLeadsAvailable},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  return new Response(response.body,{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle;export const POST=handle;
