import {dispatchFlightNotices} from '@/lib/ksa-flight-notices/worker';
import {centralCronAuthorized} from '@/lib/central-services/delivery';
import {passportReaderService} from '@/lib/passport-reader/server';
import {privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=120;
export async function GET(request:Request){
  if(!centralCronAuthorized(request.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
  if(process.env.ALISLAH_FLIGHT_NOTICES_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV!=='production')return Response.json({state:'disabled'},{headers:privateHeaders});
  try{return Response.json(await dispatchFlightNotices(passportReaderService()),{headers:privateHeaders});}
  catch{return Response.json({error:'FLIGHT_NOTICE_UNAVAILABLE'},{status:503,headers:privateHeaders});}
}
