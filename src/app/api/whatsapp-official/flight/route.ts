import {GET as verifySubscription} from '../route';
import {flightWebhook} from '@/lib/ksa-flight-notices/webhook';
import {passportReaderService} from '@/lib/passport-reader/server';
import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders,readBody} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const GET=verifySubscription;
export async function POST(request:Request){
  try{
    if(previewRuntime(process.env)||process.env.VERCEL_ENV!=='production')throw new AccessError(403,'PREVIEW_READ_ONLY');
    const raw=await readBody(request,262144);
    const result=await flightWebhook(raw,request.headers.get('x-hub-signature-256'),process.env.META_FACEBOOK_APP_SECRET,passportReaderService());
    return Response.json({ok:true,handled:result.handled},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
