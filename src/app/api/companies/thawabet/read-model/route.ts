import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';

import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {readInboxRequest} from '@/lib/live-chat/inbox-request';
import {verifyCompanyInboxPage} from '@/lib/companies/chat-inbox';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  // Authenticate before touching another project's service credential.
  // Thawabet independently verifies the same user in its private membership table.
  const actor=await requireCompanyAccess(requestCompany(request),request);
  requireCompanyWorkspaces();
  const {data:{session},error:sessionError}=await actor.supabase.auth.getSession();
  if(sessionError||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const query=new URL(request.url).searchParams;
  const allowed=new Set(['view','page','search','status','staff','resource','id','filter','country','lead_status','history','conversation','before','before_id','q','channel','inbox','stage','cursor','limit','ids']);
  if([...query.keys()].some(key=>!allowed.has(key)||query.getAll(key).length!==1))throw new AccessError(400,'INVALID_FILTER');
  const view=query.get('view');
  if(actor.profile.role==='Operations'&&!['lead-inbox','chat','group','chat-inbox','chat-receipts'].includes(view??''))throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  if(view==='chat-inbox')readInboxRequest(query);
  else if(view==='chat-receipts'){
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,ids=(query.get('ids')||'').split(',');
   if([...query.keys()].some(key=>!['view','conversation','ids'].includes(key))||!uuid.test(query.get('conversation')||'')||!ids.length||ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))throw new AccessError(400,'INVALID_RECEIPT_QUERY');
  }else if(['q','channel','inbox','stage','cursor','limit','ids'].some(key=>query.has(key)))throw new AccessError(400,'INVALID_FILTER');
  const upstream=await fetch(`${companyFunctionUrl(actor.company,'workspace')}?${query}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  if(!upstream.ok)throw new AccessError(upstream.status===401?401:upstream.status===403?403:503,'COMPANY_DATA_UNAVAILABLE');
  const result=await upstream.json();
  if(result?.company!==actor.company)throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  if(view==='chat-inbox'){
   try{
    const payload=verifyCompanyInboxPage({...result,actor:{name:actor.profile.name,username:actor.profile.username,admin:actor.profile.role==='Admin'},draftScope:{userId:actor.user.id,company:actor.company}},actor.company);
    return Response.json(payload,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
   }catch{throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');}
  }
  return Response.json(result,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){
  if(error instanceof AccessError)return accessFailure(error);
  const code=error instanceof Error?error.message:'';
  return accessFailure(new AccessError(code==='SIGN_IN_REQUIRED'?401:code==='COMPANY_ACCESS_DENIED'?403:503,code==='SIGN_IN_REQUIRED'?'SIGN_IN_REQUIRED':code==='COMPANY_ACCESS_DENIED'?'COMPANY_ACCESS_DENIED':'COMPANY_DATA_UNAVAILABLE'));
 }
}
