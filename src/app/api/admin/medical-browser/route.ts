import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {medicalDeviceAccess} from '@/lib/medical-reports/device-server';
import {sameOrigin} from '@/lib/security/policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{return Response.json(await(await medicalDeviceAccess(request)).state(),{headers:privateHeaders});}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
 if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');
 const access=await medicalDeviceAccess(request),body=await readJson(request,1024);
 if(Object.keys(body).sort().join(',')!=='data,operation'||body.operation!=='revoke'||!body.data||typeof body.data!=='object'||Array.isArray(body.data)||Object.keys(body.data).join(',')!=='deviceId')throw new AccessError(400,'MEDICAL_INVALID_INPUT');
 return Response.json(await access.revoke((body.data as Record<string,unknown>).deviceId),{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
