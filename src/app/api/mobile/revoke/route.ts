import {AccessError} from '@/lib/security/access';
import {digest,proofPattern} from '@/lib/mobile/policy';
import {mobileAdmin,mobileFailure,mobileHeaders,requireMobileLive} from '@/lib/mobile/server';
export async function POST(request:Request){try{
 requireMobileLive(request);const text=await request.text();if(text.length>512)throw new AccessError(400,'INVALID_DEVICE');
 const body=JSON.parse(text);if(typeof body.installation!=='string'||!/^[0-9a-f-]{36}$/i.test(body.installation)||!proofPattern.test(body.proof||''))throw new AccessError(400,'INVALID_DEVICE');
 const {error}=await mobileAdmin().rpc('app_mobile_device_revoke',{p_installation:body.installation,p_proof_hash:digest(body.proof)});
 if(error)throw new AccessError(503,'DEVICE_REVOKE_UNAVAILABLE');
 return Response.json({revoked:true},{headers:mobileHeaders});
}catch(error){return mobileFailure(error);}}
