import {AccessError} from '@/lib/security/access';
import {dispatchMobilePush} from '@/lib/mobile/dispatcher';
import {mobileAdmin,mobileFailure,mobileHeaders,requireMobileLive} from '@/lib/mobile/server';
import {readPushWake,verifyPushWake} from '@/lib/mobile/wake';

export const runtime='nodejs';
export const maxDuration=300;

export async function POST(request:Request){try{
 requireMobileLive(request,true);
 if(!process.env.MOBILE_PUSH_WAKE_SECRET)throw new AccessError(503,'MOBILE_SETUP_PENDING');
 let body:unknown;try{body=await readPushWake(request);}catch{throw new AccessError(400,'INVALID_WAKE');}
 if(!verifyPushWake(body,process.env.MOBILE_PUSH_WAKE_SECRET))throw new AccessError(401,'UNAUTHORIZED');
 const {data:consumed,error}=await mobileAdmin().rpc('app_mobile_push_wake_claim',{p_nonce:body.nonce,p_issued_at:body.issuedAt});
 if(error)throw new AccessError(503,'PUSH_WAKE_UNAVAILABLE');
 // A replay can never claim queue work, including after an uncertain HTTP response.
 if(consumed!==true)return Response.json({dispatched:false},{headers:mobileHeaders});
 return Response.json({dispatched:true,...await dispatchMobilePush()},{headers:mobileHeaders});
}catch(error){return mobileFailure(error);}}
