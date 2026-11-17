import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeService,policeToken} from '@/lib/police-clearance/server';
import {policeDocuments} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{const s=policeService(request),b=await readJson(request,1024);if(Object.keys(b).length!==1)throw new AccessError(400,'INVALID_POLICE_INPUT');return Response.json(await policeDocuments(s,{token:policeToken(b.token)}),{headers:{...privateHeaders,'Referrer-Policy':'no-referrer'}});}catch(e){return accessFailure(e);}}
