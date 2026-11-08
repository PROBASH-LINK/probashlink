import {AccessError,accessFailure} from '@/lib/security/access';
import {sameOrigin} from '@/lib/security/policy';
import {privateHeaders,readJson} from '@/lib/security/http';
import {medicalDeviceAccess} from '@/lib/medical-reports/device-server';
import {after} from 'next/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function POST(request:Request){try{
 if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');
 const access=await medicalDeviceAccess(request);
 const result=await access.exchange(await readJson(request,12_000));
 // A poster failure must never turn a successfully saved medical result into
 // an uncertain completion. Durable SQL leases retry on the next Chrome wake.
 after(()=>access.sendPosters());
 return Response.json(result,{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
