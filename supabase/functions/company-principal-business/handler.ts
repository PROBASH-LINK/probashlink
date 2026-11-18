import {verifyPrincipalRequest} from '../_shared/principal-signature.ts';

export const targets = {thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'} as const;
export type Agency = keyof typeof targets;
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const reply=(data:unknown,status:number)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
type Config = {company:Agency;url:string;serviceKey:string;centralPublic:string;secret:string};
function hasProjectJwtRole(key:string,ref:string,role:string){
  try{
    const parts=key.split('.');
    if(parts.length!==3||parts.some(part=>!/^[-A-Za-z0-9_]+$/.test(part)))return false;
    const claims=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
    return claims?.role===role&&claims.ref===ref;
  }catch{return false;}
}
function verifiedCentralPublicKey(key:string){
  return /^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)||hasProjectJwtRole(key,'qxuxaymcsrjpzjserwzd','anon');
}
const financeOperations=new Set(['read','command','checkout_binding','checkout_claim','checkout_ready_bound','checkout_pending',
  'checkout_rejected','checkout_settle','document_reserve','document_commit','document_read']);
export async function primaryBusiness(request:Request,config:Config,transport:typeof fetch=fetch){
  const fail=(code:number)=>reply({error:code===403?'COMPANY_ACCESS_DENIED':code===401?'SIGN_IN_REQUIRED':code===400?'INVALID_REQUEST':'COMPANY_DATA_UNAVAILABLE'},code);
  if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  const {company,url,centralPublic,secret,serviceKey}=config;
  if(!Object.hasOwn(targets,company)||url!=='https://'+targets[company]+'.supabase.co'||(!/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(serviceKey)&&!hasProjectJwtRole(serviceKey,targets[company],'service_role'))||serviceKey===centralPublic||!verifiedCentralPublicKey(centralPublic)||!/^[a-f0-9]{64}$/.test(secret))return fail(503);
  const token=request.headers.get('x-central-session')||'',stamp=request.headers.get('x-company-timestamp')||'';
  if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>9990)return fail(401);
  try{
    // Bound input before decoding/hash computation. Jobs, direct RPC names and caller-provided actor IDs are excluded.
    const stream=request.body?.getReader();if(!stream)return fail(400);
    let bytes=0;const buf=new Uint8Array(8192);
    for(;;){const chunk=await stream.read();if(chunk.done)break;if(bytes+chunk.value.length>buf.length){await stream.cancel();return fail(400);}buf.set(chunk.value,bytes);bytes+=chunk.value.length;}
    const text=new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,bytes));
    if(!await verifyPrincipalRequest(secret,company,targets[company],stamp,token,text,request.headers.get('x-company-signature')||''))return fail(403);
    const body=JSON.parse(text);
    if(!body||typeof body!=='object'||Array.isArray(body))return fail(400);
    const options={cache:'no-store' as const,redirect:'error' as const,signal:AbortSignal.timeout(10000)};
    const userHeaders={'Content-Type':'application/json',apikey:centralPublic,Authorization:'Bearer '+token};
    const centralRpc=(name:string,payload:object)=>transport(central+'/rest/v1/rpc/'+name,{...options,method:'POST',headers:userHeaders,body:JSON.stringify(payload)});
    const auth=await transport(central+'/auth/v1/user',{...options,headers:userHeaders});
    if(!auth.ok)return fail(auth.status===401||auth.status===403?401:503);
    const user=await auth.json();if(typeof user?.id!=='string'||!uuid.test(user.id))return fail(401);
    const serviceHeaders:Record<string,string>={apikey:serviceKey,'Content-Type':'application/json'};
    if(!serviceKey.startsWith('sb_secret_'))serviceHeaders.Authorization='Bearer '+serviceKey;
    if(body.action==='finance'){
      if(!['mahmuda','ayman'].includes(company) || Object.keys(body).some(key=>!['action','operation','input'].includes(key)) ||
        !financeOperations.has(body.operation) || !body.input || typeof body.input!=='object' || Array.isArray(body.input) ||
        Object.keys(body.input).some(key=>['p_actor','p_authority','user_id','role','staff_id','company'].includes(key)))return fail(400);
      const check=await centralRpc('company_finance_caller',{p_company:company});
      if(!check.ok)return fail(check.status===401?401:check.status===403?403:503);
      const authority=await check.json();
      if(authority?.company!==company || authority.subject!==user.id || !Number.isSafeInteger(authority.central_staff) ||
        !['owner','admin','hr','operations','staff'].includes(authority.role))return fail(403);
      const result=await transport(url+'/rest/v1/rpc/company_finance_dispatch',{...options,method:'POST',headers:serviceHeaders,
        body:JSON.stringify({p_authority:authority,p_operation:body.operation,p_input:body.input})});
      const value=await result.json().catch(()=>null);
      if(!result.ok){
        const status=value?.code==='42501'?403:value?.code==='22023'?400:['23505','PT409'].includes(value?.code)?409:503;
        return reply({error:typeof value?.message==='string' && /^[A-Z][A-Z0-9_]{2,90}$/.test(value.message)?value.message:'COMPANY_DATA_UNAVAILABLE'},status);
      }
      return value===null?fail(503):reply(value,200);
    }
    if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.organization!=='string'||!uuid.test(body.organization))return fail(400);
    const list=body.action==='work_categories.list', catalogue=body.action==='work_categories.catalogue';
    const create=body.action==='work_categories.create', update=body.action==='work_categories.update';
    const allowedKeys=list?['page','search']:catalogue?[]:['requestId','category'];
    if ((!list&&!catalogue&&!create&&!update)||(!list&&company!=='mahmuda'&&company!=='ayman')||
       Object.keys(body).some(k=>!['organization','action',...allowedKeys].includes(k))||
       (list&&(!Number.isInteger(body.page)||body.page<1||body.page>999999||typeof body.search!=='string'||body.search.length>80))||
       ((create||update)&&(typeof body.requestId!=='string'||!uuid.test(body.requestId)||!body.category||typeof body.category!=='object'||Array.isArray(body.category))))return fail(400);
    const responses=await Promise.all([centralRpc('app_employee_onboarding_status',{}),centralRpc('app_master_access',{p_organization_id:body.organization}),centralRpc('app_my_'+company+'_access',{})]);
    for(const response of responses){if(!response.ok)return fail(response.status===401?401:response.status===403?403:503);}
    const [onboarding,master,agency]=await Promise.all(responses.map(response=>response.json()));
    if(onboarding!=='ready'||master?.master!==true||master.userId!==user.id||master.organizationId!==body.organization||String(master.staffId)!=='7'||
       agency?.company!==company||agency.role!=='owner')return fail(403);
    const rpc=list?'company_primary_category_rows':catalogue?'company_primary_category_catalogue':'company_primary_category_save';
    const args=list?{p_page:body.page,p_search:body.search}:catalogue?{}:{p_action:create?'create':'update',p_request_id:body.requestId,p_category:body.category};
    const result=await transport(url+'/rest/v1/rpc/'+rpc,{...options,method:'POST',headers:serviceHeaders,
      body:JSON.stringify({p_actor:user.id,p_org:master.organizationId,...args})});
    if(!result.ok){
      const data=await result.json().catch(()=>null);
      const known:Record<string,number>={INVALID_CATEGORY:400,DUPLICATE_CATEGORY:409,STALE_CATEGORY:409,REQUEST_CONFLICT:409,CATEGORY_RATE_CHANGED:409,CATEGORY_SETUP_PENDING:503,CATEGORY_NOT_FOUND:404};
      if(typeof data?.message==='string'&&Object.hasOwn(known,data.message))return reply({error:data.message},known[data.message]);
      return fail(result.status===403||result.status===401||data?.code==='42501'?403:503);
    }
    return reply(await result.json(),200);
  }catch{return fail(503);}
}
