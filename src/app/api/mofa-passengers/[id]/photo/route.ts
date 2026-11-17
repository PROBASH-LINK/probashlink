import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {mofaCountry, mofaPhoto, mofaRecordId} from '@/lib/mofa-passengers/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {try {
  const actor=await requireMedicalPaymentActor('alislah',request),id=mofaRecordId((await params).id),q=new URL(request.url).searchParams;
  if([...q.keys()].some(k=>!['country','download'].includes(k)||q.getAll(k).length!==1)||q.has('download')&&q.get('download')!=='1')throw new AccessError(400,'INVALID_MOFA_INPUT');
  const country=mofaCountry(q.get('country')),file=await mofaPhoto(actor,id,country,request,q.get('download')==='1');
  if ('url' in file && file.url) return new Response(null,{status:307,headers:{...privateHeaders,Location:file.url}});
  if (!file.bytes || !file.mime) throw new AccessError(503,'MOFA_PHOTO_UNAVAILABLE');
  const ext=file.mime==='image/png'?'png':file.mime==='image/webp'?'webp':'jpg';
  return new Response(new Uint8Array(file.bytes),{headers:{...privateHeaders,'Content-Type':file.mime,'Content-Disposition':`${q.get('download')==='1'?'attachment':'inline'}; filename="passenger-photo.${ext}"`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",'Cross-Origin-Resource-Policy':'same-origin'}});
}catch(e){return accessFailure(e);}}
