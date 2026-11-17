import {centralCronAuthorized} from '@/lib/central-services/delivery';
import {passportReaderService} from '@/lib/passport-reader/server';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {privateHeaders} from '@/lib/security/http';
import {processPoliceNoticeBatch} from '@/lib/police-clearance/notice-worker';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
/** No cron is registered. Activation and a dedicated server credential are release tasks. */
export async function POST(request:Request){
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.POLICE_CLEARANCE_DISPATCH_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
 if(process.env.POLICE_CLEARANCE_API_ENABLED!=='true'||process.env.POLICE_CLEARANCE_NOTIFICATIONS_ENABLED!=='true'||process.env.VERCEL_ENV!=='production'||previewRuntime(process.env))return Response.json({state:'disabled'},{headers:privateHeaders});
 try{return Response.json(await processPoliceNoticeBatch(passportReaderService()),{headers:privateHeaders});}catch{return Response.json({error:'POLICE_DISPATCH_UNAVAILABLE'},{status:503,headers:privateHeaders});}
}
