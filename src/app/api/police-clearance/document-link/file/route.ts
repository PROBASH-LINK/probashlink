import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeService,policeToken,policeId,policeRpc} from '@/lib/police-clearance/server';
import {policeDocumentBytes} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const s=policeService(request),b=await readJson(request,1024);if(Object.keys(b).some(k=>!['token','documentId'].includes(k))||Object.keys(b).length!==2)throw new AccessError(400,'INVALID_POLICE_INPUT');
 const f=await policeDocumentBytes(s,await policeRpc(s,'app_police_clearance_document_file',{p_job:null,p_token:policeToken(b.token),p_document:policeId(b.documentId)}));
 return new Response(new Uint8Array(f.bytes),{headers:{...privateHeaders,'Content-Type':f.mime,'Content-Disposition':'inline','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}catch(e){return accessFailure(e);}}
