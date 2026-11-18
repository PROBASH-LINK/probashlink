import {centralCronAuthorized} from '@/lib/central-services/delivery';
import {companyBusinessService} from '@/lib/companies/business-service';
import {runMedicalSlipDelivery} from '@/lib/medical-payments/slip-delivery';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {privateHeaders} from '@/lib/security/http';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request){
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
 if(process.env.VERCEL_ENV!=='production'||previewRuntime(process.env))return Response.json({state:'disabled'},{headers:privateHeaders});
 try{return Response.json(await runMedicalSlipDelivery(companyBusinessService('alislah',true)),{headers:privateHeaders});}
 catch{return Response.json({error:'SLIP_DELIVERY_UNAVAILABLE'},{status:503,headers:privateHeaders});}
}
