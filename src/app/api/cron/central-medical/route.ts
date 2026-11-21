import {companyBusinessService} from '@/lib/companies/business-service';
import {centralCompanies,type CentralCompany} from '@/lib/central-services/model';
import {centralCronAuthorized,companyMedicalSender,nextCompanyMedicalDelivery,resolveCentralMetaConfig,runCentralMedicalDelivery} from '@/lib/central-services/delivery';
import {privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request){
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
 if(process.env.CENTRAL_SERVICES_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')return Response.json({state:'disabled'},{headers:privateHeaders});
 const unavailable:CentralCompany[]=[],setupRequired:CentralCompany[]=[];
 const candidates=await Promise.all(centralCompanies.map(async company=>{
  const selection=companyMedicalSender(company,process.env);
  const phoneId=selection?.source==='dedicated'?selection.config.phoneId:selection?.phoneId;
  if(!selection||phoneId==='1316430438228100'){setupRequired.push(company);return null;}
  try{
   const store=companyBusinessService(company,true);
   const config=await resolveCentralMetaConfig(store,selection);
   if(!config){setupRequired.push(company);return null;}
   const job=await nextCompanyMedicalDelivery(store,company);
   return job?{company,store,config,job}:null;
  }catch{unavailable.push(company);return null;}
 }));
 const next=candidates.filter(s=>s!==null).sort((a,b)=>Date.parse(a.job.queuedAt)-Date.parse(b.job.queuedAt)||a.job.jobId.localeCompare(b.job.jobId))[0];
 try{
  const result=next?await runCentralMedicalDelivery(next.store,next.config,next.company):{state:unavailable.length?'unavailable':setupRequired.length===centralCompanies.length?'setup_required':'idle'};
  return Response.json({...result,company:next?.company??null,unavailable,setupRequired},{status:result.state==='unavailable'?503:200,headers:privateHeaders});
 }catch{return Response.json({error:'CENTRAL_DELIVERY_UNAVAILABLE',company:next?.company},{status:503,headers:privateHeaders});}
}
