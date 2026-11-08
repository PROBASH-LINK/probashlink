import {centralAdminClient} from '@/lib/central-services/server';
import {centralCronAuthorized,centralMetaSelection,resolveCentralMetaConfig,runCentralMedicalDelivery} from '@/lib/central-services/delivery';
import {privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request){
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
 if(process.env.CENTRAL_SERVICES_ENABLED!=='true'||previewRuntime(process.env))return Response.json({state:'disabled'},{headers:privateHeaders});
 const selection=centralMetaSelection(process.env);
 if(!selection)return Response.json({state:'setup_required'},{headers:privateHeaders});
 try{
  const store=centralAdminClient(),config=await resolveCentralMetaConfig(store,selection);
  if(!config)return Response.json({state:'setup_required'},{headers:privateHeaders});
  return Response.json(await runCentralMedicalDelivery(store,config),{headers:privateHeaders});
 }
 catch{return Response.json({error:'CENTRAL_DELIVERY_UNAVAILABLE'},{status:503,headers:privateHeaders});}
}
