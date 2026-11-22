import {previewRuntime} from '@/lib/security/preview-write-policy';
import {masterWorkspaceRpc,originalWorkspaceMaster} from '@/lib/companies/master-workspace-rpc';
import {passportDocumentLink} from '@/lib/companies/passport-document';
import {companyWorkspaceReader} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';

import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {readInboxRequest} from '@/lib/live-chat/inbox-request';
import {verifyCompanyInboxPage} from '@/lib/companies/chat-inbox';
import {passportDemoEnabled,passportDemoPage,workflowDemoPage} from '@/lib/lead-routing/passport-demo';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  // Authenticate before touching another project's service credential.
  // Thawabet independently verifies the same user in its private membership table.
  const actor=await requireCompanyAccess(requestCompany(request),request);
  requireCompanyWorkspaces();
  const query=new URL(request.url).searchParams;
  const allowed=new Set(['view','page','search','status','staff','resource','id','filter','country','lead_status','history','conversation','before','before_id','q','channel','inbox','stage','cursor','limit','ids','peer']);
  if([...query.keys()].some(key=>!allowed.has(key)||query.getAll(key).length!==1))throw new AccessError(400,'INVALID_FILTER');
  const view=query.get('view');
  if(actor.profile.role==='Operations'&&!['lead-inbox','chat','group','staff-roster','direct','direct-file','chat-inbox','chat-receipts'].includes(view??''))throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  let inboxPageSize=100;
  if(view==='chat-inbox'){
   const inbox=readInboxRequest(query);
   if('limit' in inbox)inboxPageSize=inbox.limit;
  }else if(view==='chat-receipts'){
   const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,ids=(query.get('ids')||'').split(',');
   if([...query.keys()].some(key=>!['view','conversation','ids'].includes(key))||!uuid.test(query.get('conversation')||'')||!ids.length||ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))throw new AccessError(400,'INVALID_RECEIPT_QUERY');
  }else if(['q','channel','inbox','stage','cursor','limit','ids'].some(key=>query.has(key))||(query.has('peer')&&view!=='direct'))throw new AccessError(400,'INVALID_FILTER');
  if((view==='passports'||view==='workflow')&&passportDemoEnabled(request,actor.company,actor.profile.role)){
   // Local mock preview only (same guard family as the Customer Chat mock): never reaches a real gateway.
   const page=query.get('page')??'0';
   if(!/^\d{1,6}$/.test(page))throw new AccessError(400,'INVALID_FILTER');
   const body=view==='workflow'
    ?workflowDemoPage(actor.profile.username,Number(page),query.get('search')??'',query.get('filter')??'ALL_PASSPORT')
    :passportDemoPage(actor.profile.username,actor.profile.name,Number(page),query.get('search')??'',query.get('status')??'All');
   return Response.json(body,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  if(view==='passports'||view==='workflow'){
   const master=await originalWorkspaceMaster(actor,request);
   if(master){
    const keys=view==='workflow'?['view','page','search','filter']:['view','page','search','staff','status'];
    const page=query.get('page')??'0';
    if([...query.keys()].some(k=>!keys.includes(k))||!/^\d{1,6}$/.test(page)||Number(page)>100000)throw new AccessError(400,'INVALID_FILTER');
    const args={p_page:Number(page),p_search:query.get('search')??'',...(view==='workflow'?{p_filter:query.get('filter')??'ALL_PASSPORT'}:{p_staff:query.get('staff')??'',p_status:query.get('status')??'All'})};
    const {data,error}=await masterWorkspaceRpc(master,actor,view==='workflow'?'company_master_workflow_page':'company_master_passport_page',args);
    if(error)throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:503,'COMPANY_PASSPORT_DATA_UNAVAILABLE');
    if(data.page!==Number(page)||!Number.isSafeInteger(data.total)||data.total<0||!Array.isArray(data.rows))throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
    const canSave=process.env[actor.company.toUpperCase()+'_MASTER_WORKSPACE_WRITES_ENABLED']==='true'&&!previewRuntime(process.env)&&process.env.VERCEL_ENV!=='preview';
    return Response.json({...data,editableSimpleStages:view==='workflow'&&canSave?['police_status']:[]},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
   }
  }
  const business=await companyWorkspaceReader(actor,request);
  const upstream=await fetch(`${business.edgeUrl('workspace')}?${query}`,{headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  if(!upstream.ok){
   if(upstream.status===401)throw new AccessError(401,'SIGN_IN_REQUIRED');
   if(upstream.status===403)throw new AccessError(403,'COMPANY_ACCESS_DENIED');
   if(upstream.status===503){
    const unavailable=await upstream.json().catch(()=>null);
    if(['SNAPSHOT_OWNERSHIP_UNVERIFIED','AUTH_UNAVAILABLE','COMPANY_DATA_AUTHORIZATION_UNAVAILABLE'].includes(unavailable?.error))throw new AccessError(503,unavailable.error);
    throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
   }
   // A well-formed cursor can still belong to a different filter or session.
   // Only the gateway's explicit client error is safe to return as a bad filter.
   if(upstream.status===400 && (await upstream.json().catch(()=>null))?.error==='INVALID_FILTER')
    throw new AccessError(400,'INVALID_FILTER');
   throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  }
  const result=await upstream.json();
  if(result?.company!==actor.company)throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  if(view==='passport-document'){
   const id=Number(query.get('id'));
   if(actor.company!=='thawabet'||!Number.isSafeInteger(id)||id<1||String(result.id)!==String(id))throw new AccessError(503,'DOCUMENT_BINDING_INVALID');
   return Response.json({company:actor.company,id,scan:result.scan?passportDocumentLink(actor.company,id):null},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  if(view==='chat-inbox'){
   try{
    const payload=verifyCompanyInboxPage({...result,actor:{name:actor.profile.name,username:actor.profile.username,admin:actor.profile.role==='Admin'},draftScope:{userId:actor.user.id,company:actor.company}},actor.company,inboxPageSize);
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
