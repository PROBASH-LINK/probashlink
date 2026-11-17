import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeService,policeToken,policeRpc} from '@/lib/police-clearance/server';
import {policeDocumentBytes,policeByteStream} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const s=policeService(request),b=await readJson(request,1024);if(Object.keys(b).length!==1)throw new AccessError(400,'INVALID_POLICE_INPUT');
 const file=await policeDocumentBytes(s,await policeRpc(s,'app_police_clearance_photo',{p_token:policeToken(b.token)}));
 return new Response(policeByteStream(file.bytes),{headers:{...privateHeaders,'Content-Type':file.mime,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}catch(e){return accessFailure(e);}}
