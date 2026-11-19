import 'server-only';
import {publicAuthConfiguration} from '@/lib/security/public-auth-config';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
// App-side copy of supabase/functions/_shared/principal-signature.ts: Vercel uploads exclude /supabase
// (.vercelignore). tests/security/company-principal-app.test.mjs keeps the two files byte-identical.
import {signPrincipalRequest} from './principal-signature';
import type {requireCompanyAccess} from './access';
import {businessProject,companyProjectRefs} from './business-project';
import type {CompanyRows} from './modules';

type Actor=Awaited<ReturnType<typeof requireCompanyAccess>>;

export function primaryBusinessEnabled(company:Actor['company']){
  if (process.env.PROBASHLINK_DATABASE_MODE !== undefined) return false;
  return process.env[company.toUpperCase()+'_PRIMARY_BUSINESS_MODE']==='bound-actions';
}

type Operation =
  | {action:'work_categories.list';page:number;search:string}
  | {action:'work_categories.catalogue'}
  | {action:'work_categories.create'|'work_categories.update';requestId:string;category:Record<string,unknown>};

export async function signedCompanyRequest(actor:Actor,write:boolean,payload:string,finance=false) {
  if (process.env.PROBASHLINK_DATABASE_MODE !== undefined) throw new AccessError(503,'SECONDARY_PROJECT_DISABLED');
  const {data:{session}}=await actor.supabase.auth.getSession();
  if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const company=actor.company,ref=companyProjectRefs[company],prefix=company.toUpperCase();
  const secret=process.env[prefix+'_PRIMARY_BUSINESS_HMAC_KEY'];
  if(!secret||!/^[a-f0-9]{64}$/.test(secret)||Object.keys(companyProjectRefs).some(id=>id!==company&&process.env[id.toUpperCase()+'_PRIMARY_BUSINESS_HMAC_KEY']===secret))throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
  let config;
  try {
    const scope=finance?'FINANCE':'PRIMARY_CATEGORY';
    const scoped=finance || process.env[prefix+'_PRIMARY_CATEGORY_WRITES_ENABLED']!==undefined;
    const env=scoped ? {...process.env,[prefix+'_WORKSPACE_DATA_MODE']:'destination',[prefix+'_DATA_WRITES_ENABLED']:process.env[prefix+'_'+scope+'_WRITES_ENABLED']} : process.env;
    config=businessProject(company,write,env);
  }
  catch(error){
    if(error instanceof Error&&error.message==='COMPANY_DATA_WRITES_DISABLED')throw new AccessError(403,'COMPANY_DATA_WRITES_DISABLED');
    throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
  }
  // The destination Edge gateway keeps platform JWT verification on. Its public anonymous
  // transport credential cannot authorize the business function or replace the Central user.
  const gateway=process.env[prefix+'_PRINCIPAL_GATEWAY_ANON_JWT'] || config.key;
  try {
    if(gateway.split('.').length!==3)throw Error();
    publicAuthConfiguration({url:config.url,anonKey:gateway});
  } catch {throw new AccessError(503,'COMPANY_GATEWAY_IDENTITY_NOT_CONFIGURED');}
  let signedAt=Date.now();
  if(finance){
    // Use the authenticated issuer's clock for the existing 30-second signature window.
    // The destination obtains its own current grant before making any business request.
    const started=performance.now();
    const {data:grant,error}=await actor.supabase.rpc('company_finance_caller',{p_company:company});
    if(error) throw new AccessError(error.code==='42501'?403:503,'FINANCE_CENTRAL_AUTHORITY_UNAVAILABLE');
    if(grant?.company!==company || grant.subject!==actor.user.id || grant.role!==actor.companyRole)
      throw new AccessError(403,'FINANCE_AUTHORITY_MISMATCH');
    signedAt=Date.parse(grant.issued_at);
    if(!Number.isFinite(signedAt) || performance.now()-started>10000) throw new AccessError(503,'FINANCE_AUTHORITY_EXPIRED');
  }
  if(!finance && process.env.COMPANY_HANDOFF_CLOCK==='central-auth'){
    const centralUrl='https://qxuxaymcsrjpzjserwzd.supabase.co';
    if(process.env.NEXT_PUBLIC_SUPABASE_URL!==centralUrl) throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
    const publicAuth=publicAuthConfiguration({url:centralUrl,publishableKey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,anonKey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY});
    const clock=await fetch(centralUrl+'/auth/v1/user',{headers:{apikey:publicAuth.key,Authorization:'Bearer '+session.access_token},
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!clock.ok || (await clock.json()).id!==actor.user.id) throw new AccessError(403,'COMPANY_ACCESS_DENIED');
    signedAt=Date.parse(clock.headers.get('date')??'');
    if(!Number.isFinite(signedAt)) throw new AccessError(503,'CENTRAL_CLOCK_UNAVAILABLE');
  }
  const stamp=String(signedAt),token=session.access_token;
  const signature=await signPrincipalRequest(secret,company,ref,stamp,token,payload);
  const response=await fetch(config.url+'/functions/v1/company-principal-business',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{'Content-Type':'application/json',apikey:config.key,Authorization:'Bearer '+gateway,'x-central-session':token,'x-company-timestamp':stamp,'x-company-signature':signature},body:payload});
  return response;
}

export async function primaryCatalogueOperation(actor:Actor,request:Request,operation:Operation){
  const write=operation.action==='work_categories.create'||operation.action==='work_categories.update';
  if(!primaryBusinessEnabled(actor.company)||request.method!==(write?'POST':'GET')||actor.companyRole!=='owner')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  const master=await requireMasterOwner(request);
  if(actor.user.id!==master.user.id||master.masterStaffId!=='7')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  const response=await signedCompanyRequest(actor, write, JSON.stringify({...operation,organization:master.organizationId}));
  if(!response.ok){
    const data=await response.json().catch(()=>null);
    const known=['INVALID_CATEGORY','DUPLICATE_CATEGORY','STALE_CATEGORY','REQUEST_CONFLICT','CATEGORY_RATE_CHANGED','CATEGORY_SETUP_PENDING','CATEGORY_NOT_FOUND'];
    if(known.includes(data?.error)&&[400,404,409,503].includes(response.status))throw new AccessError(response.status,data.error);
    throw new AccessError(response.status===401?401:response.status===403?403:503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE');
  }
  return await response.json();
}

export async function primaryCategoryRows(actor:Actor,request:Request,page:number,search:string):Promise<CompanyRows>{
  const company=actor.company;
  const result=await primaryCatalogueOperation(actor,request,{action:'work_categories.list',page,search});
  const columns=['id','trade','rate','type','destination'];
  if(result?.company!==company||result.module!=='categories'||result.page!==page||result.pageSize!==30||!Number.isSafeInteger(result.total)||result.total<0||
     !Array.isArray(result.rows)||result.rows.length>30||result.rows.some((row:Record<string,unknown>)=>!row||Object.keys(row).length!==columns.length||
       !columns.every(key=>Object.hasOwn(row,key))||!Number.isSafeInteger(row.id)||columns.slice(1).some(key=>row[key]!==null&&typeof row[key]!=='string')))throw new AccessError(503,'INVALID_COMPANY_RESPONSE');
  return {company,module:'categories',page,pageSize:30,total:result.total,rows:result.rows};
}
