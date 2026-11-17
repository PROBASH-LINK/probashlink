import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {openOkalaDocument,okalaCountry,okalaId,okalaEnabled} from '@/lib/okala-visa/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{const actor=await requireMedicalPaymentActor('alislah',request);okalaEnabled();const id=okalaId((await params).id),q=new URL(request.url).searchParams;if([...q.keys()].some(k=>k!=='country'||q.getAll(k).length!==1))throw new AccessError(400,'INVALID_OKALA_INPUT');const url=await openOkalaDocument(actor,id,okalaCountry(q.get('country')),request);return new Response(null,{status:307,headers:{...privateHeaders,Location:url}});}catch(e){return accessFailure(e);}}
