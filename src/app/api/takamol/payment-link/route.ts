import {accessFailure,AccessError} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {paymentLinkService,tokenValid,linkFailure} from '@/lib/takamol/payment-link-server';
import {isUuid} from '@/lib/security/policy';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{const service=paymentLinkService(request),body=await readJson(request,1024);
 if(Object.keys(body).length!==1||!tokenValid(body.token))throw new AccessError(404,'PAYMENT_LINK_UNAVAILABLE');
 const{data,error}=await service.rpc('app_takamol_payment_link_context',{p_token:body.token});if(error)linkFailure(error);
 if(!isUuid(data?.jobId)||typeof data.name!=='string'||typeof data.passportNo!=='string'||data.amountMinor!==2500000||data.currency!=='BDT')throw new AccessError(503,'INVALID_PAYMENT');
 return Response.json(data,{headers:{...privateHeaders,'Referrer-Policy':'no-referrer'}});
}catch(e){return accessFailure(e);}}
