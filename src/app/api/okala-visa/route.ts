import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {getOkalaWorkspace,lookupOkalaPassport,okalaCommand,okalaCountry,okalaEnabled} from '@/lib/okala-visa/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request){try{const actor=await requireMedicalPaymentActor('alislah',request);okalaEnabled();const q=new URL(request.url).searchParams;if([...q.keys()].some(k=>!['country','passportNo'].includes(k)||q.getAll(k).length!==1))throw new AccessError(400,'INVALID_OKALA_INPUT');const country=okalaCountry(q.get('country'));return Response.json(q.has('passportNo')?await lookupOkalaPassport(actor,country,q.get('passportNo')):await getOkalaWorkspace(actor,country),{headers:privateHeaders});}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');const actor=await requireMedicalPaymentActor('alislah',request);okalaEnabled();return Response.json(await okalaCommand(actor,request),{headers:privateHeaders});}catch(e){return accessFailure(e);}}
