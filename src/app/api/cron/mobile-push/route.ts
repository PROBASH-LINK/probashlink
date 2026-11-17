import {timingSafeEqual} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {mobileFailure,mobileHeaders,requireMobileLive} from '@/lib/mobile/server';
import {dispatchMobilePush} from '@/lib/mobile/dispatcher';
export const runtime='nodejs';
export const maxDuration=300;
export async function GET(request:Request){try{
 const expected=process.env.CRON_SECRET||process.env.MOBILE_PUSH_CRON_SECRET,received=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 if(!expected||expected.length<16||Buffer.byteLength(expected)!==Buffer.byteLength(received)||!timingSafeEqual(Buffer.from(expected),Buffer.from(received)))throw new AccessError(401,'UNAUTHORIZED');
 requireMobileLive(request,true);
 return Response.json(await dispatchMobilePush(),{headers:mobileHeaders});
}catch(error){return mobileFailure(error);}}
