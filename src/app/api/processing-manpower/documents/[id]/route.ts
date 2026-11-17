import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {okalaCountry} from '@/lib/okala-visa/server';
import {openEcDocument,ecId,manpowerEnabled} from '@/lib/processing-manpower/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{const actor=await requireMedicalPaymentActor('alislah',request);manpowerEnabled();const id=ecId((await params).id),q=new URL(request.url).searchParams;if([...q.keys()].some(k=>k!=='country'||q.getAll(k).length!==1))throw new AccessError(400,'INVALID_MANPOWER_EC_INPUT');const file=await openEcDocument(actor,id,okalaCountry(q.get('country')),request);const filename=encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());return new Response(file.bytes,{headers:{...privateHeaders,'Content-Type':'application/pdf','Content-Length':String(file.bytes.length),'Content-Disposition':`inline; filename="EC-COPY.pdf"; filename*=UTF-8''${filename}`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':'sandbox'}});}catch(e){return accessFailure(e);}}
