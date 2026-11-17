import {centralCronAuthorized} from '@/lib/central-services/delivery';
import {passportReaderService} from '@/lib/passport-reader/server';
import {runAssignmentHandoff} from '@/lib/assignment-handoff/delivery';
import {privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
export const runtime='nodejs';export const maxDuration=120;export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
 if(process.env.ALISLAH_ASSIGNMENT_HANDOFF_ENABLED!=='true'||previewRuntime(process.env))return Response.json({state:'disabled'},{headers:privateHeaders});
 try{return Response.json(await runAssignmentHandoff(passportReaderService()),{headers:privateHeaders});}catch{return Response.json({error:'HANDOFF_UNAVAILABLE'},{status:503,headers:privateHeaders});}
}
