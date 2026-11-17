import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {passportReaderService} from '@/lib/passport-reader/server';
import {policeId,policeRpc} from '@/lib/police-clearance/server';
import {policeCaseActor,policeDocumentBytes} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string;documentId:string}>}){try{
 const a=await policeCaseActor(request),p=await params,d=await policeRpc(a.supabase,'app_police_clearance_document_file',{p_job:policeId(p.id),p_token:null,p_document:policeId(p.documentId)}),f=await policeDocumentBytes(passportReaderService(),d);
 return new Response(new Uint8Array(f.bytes),{headers:{...privateHeaders,'Content-Type':f.mime,'Content-Disposition':'inline','X-Content-Type-Options':'nosniff'}});
}catch(e){return accessFailure(e);}}
