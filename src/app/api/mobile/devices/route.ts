import {AccessError} from '@/lib/security/access';
import {digest,validDevice} from '@/lib/mobile/policy';
import {mobileActor,mobileFailure,mobileHeaders,requireMobileLive,requireMobileOrigin} from '@/lib/mobile/server';
export async function POST(request:Request){try{
 requireMobileLive(request);requireMobileOrigin(request);
 const text=await request.text();if(text.length>5500)throw new AccessError(400,'INVALID_DEVICE');
 const body=JSON.parse(text);if(!validDevice(body))throw new AccessError(400,'INVALID_DEVICE');
 const {client}=await mobileActor();
 const {error}=await client.rpc('app_mobile_device_register',{p_installation:body.installation,p_proof_hash:digest(body.proof),p_platform:body.platform,p_token:body.token});
 if(error)throw new AccessError(error.code==='42501'?403:503,'DEVICE_REGISTRATION_FAILED');
 return Response.json({registered:true},{headers:mobileHeaders});
}catch(error){return mobileFailure(error);}}
