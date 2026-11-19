import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {companyBusinessService} from '@/lib/companies/business-service';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requireCompanyAccess} from '@/lib/companies/access';
import {authConfiguration} from '@/lib/security/auth-config';

export const dynamic='force-dynamic';
async function authorizeCompanySettings(company:CompanyId,request:Request) {
  const master=await requireMasterOwner(request);
  if(company==='alislah')return master;
  const actor=await requireCompanyAccess(company,request);
  if(actor.user.id!==master.user.id||actor.companyRole!=='owner')throw new AccessError(403,'PASSPORT_READER_ACCESS_DENIED');
  await companyBusinessData(actor,request);
  return master;
}
async function state(company:CompanyId){
  const db=companyBusinessService(process.env.PROBASHLINK_DATABASE_MODE==='central'?'alislah':company,false);
  if(company!=='alislah'){
    const overview=await db.rpc('passport_reader_overview',{p_company:company});
    if(overview.error||overview.data?.company!==company)throw new AccessError(503,'PASSPORT_READER_UNAVAILABLE');
    const prefix=company.toUpperCase()+'_PASSPORT_OCR_';
    return {...overview.data,provider:process.env[prefix+'PROVIDER']??null,model:process.env[prefix+'MODEL']??null};
  }
  const [overview,settings]=await Promise.all([db.rpc('passport_reader_overview',{p_company:company}),db.from('ai_settings').select('key,value').in('key',['ai_provider','openai_model','gemini_model'])]);
  if(overview.error||overview.data?.company!==company||settings.error)throw new AccessError(503,'PASSPORT_READER_UNAVAILABLE');
  const values=Object.fromEntries((settings.data||[]).map(row=>[row.key,row.value])),provider=values.ai_provider||'gemini';
  return {...overview.data,provider,model:provider==='openai'?values.openai_model:values.gemini_model};
}
export async function GET(request:Request){try{
  const params=new URL(request.url).searchParams,company=params.get('company');
  if(!isCompanyId(company)||[...params.keys()].some(key=>key!=='company')||params.getAll('company').length!==1)throw new AccessError(400,'PASSPORT_READER_INVALID');
  await authorizeCompanySettings(company,request);
  return Response.json(await state(company),{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
  const body=await readJson(request,2048);
  if(Object.keys(body).length!==2||!isCompanyId(body.company)||typeof body.enabled!=='boolean')throw new AccessError(400,'PASSPORT_READER_INVALID');
  const actor=await authorizeCompanySettings(body.company,request);
  if((await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
  const db=companyBusinessService(process.env.PROBASHLINK_DATABASE_MODE==='central'?'alislah':body.company,true);
  const {data,error}=await db.from('passport_reader_settings').update({enabled:body.enabled,updated_at:new Date().toISOString(),updated_by:actor.user.id}).eq('company',body.company).select('company').single();
  if(error||!data)throw new AccessError(503,'PASSPORT_READER_UNAVAILABLE');
  return Response.json(await state(body.company),{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
