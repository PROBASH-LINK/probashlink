import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {mofaCountry,mofaRecordId} from '@/lib/mofa-passengers/server';
import {loadFingerDocument} from '@/lib/mofa-passengers/finger';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
  const actor=await requireMedicalPaymentActor('alislah',request),id=mofaRecordId((await params).id),q=new URL(request.url).searchParams;
  if([...q.keys()].some(k=>!['country','download'].includes(k)||q.getAll(k).length!==1)||q.has('download')&&q.get('download')!=='1')throw new AccessError(400,'INVALID_MOFA_INPUT');
  const url=await loadFingerDocument(actor,id,mofaCountry(q.get('country')),request,q.get('download')==='1');
  // Keep the PDF body out of Vercel's 4.5 MB response limit. The exact verified
  // private object receives a short, one-minute read capability after authorization.
  return new Response(null,{status:307,headers:{...privateHeaders,Location:url}});
}catch(e){return accessFailure(e);}}
