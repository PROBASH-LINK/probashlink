import {accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMedicalGroupWorker,medicalGroupWorkerAction} from '@/lib/medical-payments/group-worker';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){try{
 requireMedicalGroupWorker(request);
 return Response.json(await medicalGroupWorkerAction(await readJson(request,4096)),{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
