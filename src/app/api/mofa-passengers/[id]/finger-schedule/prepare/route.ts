import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {mofaRecordId} from '@/lib/mofa-passengers/server';
import {prepareFingerSchedule} from '@/lib/mofa-passengers/finger';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
  if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');
  const actor=await requireMedicalPaymentActor('alislah',request),id=mofaRecordId((await params).id);
  return Response.json(await prepareFingerSchedule(actor,id,request),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
