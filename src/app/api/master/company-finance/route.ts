import {isSupportedCountry} from '@/lib/finance/country-scope';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireCompanyAccess} from '@/lib/companies/access';
import {masterWorkspaceMode,masterWorkspaceRpc} from '@/lib/companies/master-workspace-rpc';
import {companyBusinessData} from '@/lib/companies/business-data';
import {centralBusinessOrigin} from '@/lib/companies/business-project';
import {isCompanyId} from '@/lib/companies/catalog';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {privateHeaders,readJson} from '@/lib/security/http';
import {applyPackageAttestation} from '@/lib/company-finance/package-attestation';
import {closingFinanceSummary} from '@/lib/company-finance/closing-summary';
import {exactFinanceResponse} from '@/lib/company-finance/exact-response';
export const dynamic='force-dynamic';
export const maxDuration=60;
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
  const master=await requireMasterOwner(request),q=new URL(request.url).searchParams,company=q.get('company'),view=q.get('view')??'finance';
  if(!isCompanyId(company)||!['finance','ksa','savings'].includes(view))throw new AccessError(400,'INVALID_INPUT');
  if(['company','view','country'].some(key=>q.getAll(key).length>1))throw new AccessError(400,'INVALID_INPUT');
  const summary=q.getAll('summary');
  if(summary.length && (summary.length!==1||summary[0]!=='executive'||view!=='finance'||request.method!=='GET'))throw new AccessError(400,'INVALID_INPUT');
  const country=q.get('country')??'Saudi Arabia';if(!isSupportedCountry(country))throw new AccessError(400,'INVALID_COUNTRY');
  const companyActor=company==='alislah'?null:await requireCompanyAccess(company,request);
  if(companyActor&&(companyActor.user.id!==master.user.id||companyActor.company!==company||
    (companyActor.profile.identityScope==='management'&&companyActor.profile.organizationId!==master.organizationId)))throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  const bound=companyActor&&masterWorkspaceMode(companyActor.company);
  if(request.method==='POST'&&!bound&&process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  let rpc='master_company_finance_read';
  let args:Record<string,unknown>={p_company:company,p_view:view,p_country:country};
  if(request.method==='POST'){
   const key=request.headers.get('Idempotency-Key');if(!key||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key))throw new AccessError(400,'IDEMPOTENCY_KEY_REQUIRED');
   const body=await readJson(request,20000);const allowed=view==='ksa'?['ksa_parties','due_payment_ledger','ksa_assignee_rates','ksa_assignee_payments','passport_list']:view==='savings'?['debt_account','debt_repayments','deposit_money']:[];
   if(!allowed.includes(String(body.resource))||!['insert','update','upsert'].includes(String(body.action))||!body.input||typeof body.input!=='object'||Array.isArray(body.input))throw new AccessError(400,'INVALID_INPUT');
   rpc='master_company_finance_save';
   args={p_company:company,p_request_id:key,p_resource:body.resource,p_action:body.action,p_input:body.input,p_id:body.id??null,p_expected:body.expected??null};
  }
  const financeRead=request.method==='GET'&&view==='finance';
  const source=companyActor&&!bound ? await companyBusinessData(companyActor,request,
   financeRead?{country,exactResponse:exactFinanceResponse}:undefined) : null;
  if(companyActor&&!bound&&!source?.client)throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
  const client=source?source.client:master.supabase;
  const result=bound
   ?await masterWorkspaceRpc(master,companyActor,request.method==='POST'?'company_master_finance_save':'company_master_finance_read',args,financeRead?exactFinanceResponse:undefined)
   :await client.rpc(rpc,args);
  if(result.error){const known=['EXCEEDS_DEBT','INSUFFICIENT_SAVINGS','OPENING_BALANCE_REQUIRED','PASSPORT_NOT_READY','ALREADY_DEPOSITED','RECORD_CHANGED','IDEMPOTENCY_CONFLICT','SUPPLIER_REQUIRED','RATE_REQUIRED','DUPLICATE_RATE','INVALID_INPUT'];throw new AccessError(result.error.code==='42501'?403:known.includes(result.error.message)?409:503,known.includes(result.error.message)?result.error.message:'FINANCE_WORKSPACE_UNAVAILABLE');}
  if(result.data?.company!==company)throw new AccessError(503,'COMPANY_RESPONSE_MISMATCH');
  if(financeRead){
   if(result.data.country!==country)throw new AccessError(503,'FINANCE_COUNTRY_MISMATCH');
   let receipts:unknown=null;
   // The companion aggregate belongs to Central. An independent destination cannot borrow its totals.
   if(company==='alislah'||source?.origin===centralBusinessOrigin){
    try{
     const scoped=await client.rpc('master_company_finance_receipts',{p_company:company,p_country:country});
     if(scoped.error?.code==='42501')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
     if(!scoped.error)receipts=scoped.data;
    }catch(error){if(error instanceof AccessError)throw error;}
   }
   const centralPackages=company==='alislah'
    ? process.env.NEXT_PUBLIC_SUPABASE_URL===centralBusinessOrigin
    : source?.origin===centralBusinessOrigin;
   const packages=centralPackages
    ? applyPackageAttestation(result.data,company,country,process.env.MASTER_FINANCE_PACKAGE_ATTESTATION)
    : result.data;
   const aggregate=closingFinanceSummary(packages,company,country,receipts);
   if(!aggregate)throw new AccessError(503,'FINANCE_SUMMARY_UNVERIFIED');
   return Response.json(summary.length?aggregate:{...packages,financeSummary:aggregate},{headers:privateHeaders});
  }
  const data=bound && request.method==='GET' && view==='ksa' ? {...result.data,requiresDepartureCommand:true}:result.data;
  return Response.json(data,{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
export const GET=handle,POST=handle;
