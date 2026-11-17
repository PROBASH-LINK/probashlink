import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {updateProcessingManpowerStatus,manpowerEnabled} from '@/lib/processing-manpower/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request){try{if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');const actor=await requireMedicalPaymentActor('alislah',request);manpowerEnabled();return Response.json(await updateProcessingManpowerStatus(actor,request),{headers:privateHeaders});}catch(e){return accessFailure(e);}}
