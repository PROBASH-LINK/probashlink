import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readBody,readJson} from '@/lib/security/http';
import {centralServiceAccess,centralRead,centralCommand,centralUpload,centralDocument,centralRpcFailure} from '@/lib/central-services/server';
import {CentralInputError,centralUUID,centralDocumentMaxBytes,parseCentralQuery,parseCentralEnvelope} from '@/lib/central-services/contracts';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
const fail=(error:unknown)=>accessFailure(error instanceof CentralInputError?new AccessError(400,error.code):error);
export async function GET(request:Request){
 try{
  const q=new URL(request.url).searchParams,parsed=parseCentralQuery(q),actor=await centralServiceAccess(parsed.company,request);
  const view=q.get('view')||'requests';
  if(view==='passports'){
   await centralRead(actor,null,{limit:1});
   if(parsed.company==='all')throw new AccessError(400,'EXACT_COMPANY_REQUIRED');
   const {data,error}=await actor.supabase.rpc('app_paid_service_passports',{p_company:parsed.company,p_search:parsed.payload.search});
   if(error)centralRpcFailure(error);
   if(!Array.isArray(data)||data.length>500||data.some(row=>!row||typeof row.id!=='string'||!/^[1-9]\d{0,17}$/.test(row.id)||typeof row.name!=='string'||row.name.length>160||typeof row.passport_no!=='string'||!/^[A-Z0-9-]{4,24}$/.test(row.passport_no)||typeof row.staff!=='string'))throw new AccessError(503,'PASSPORT_RESPONSE_NOT_VERIFIED');
   return Response.json({rows:data},{headers:privateHeaders});
  }
  if(view==='document'){
   const documentId=q.get('document_id');
   if(!parsed.requestId||!centralUUID(documentId))throw new AccessError(400,'INVALID_DOCUMENT');
   const doc=await centralDocument(actor,parsed.requestId,documentId),ext=doc.mime==='application/pdf'?'pdf':doc.mime==='image/png'?'png':'jpg';
   return new Response(doc.bytes as unknown as BodyInit,{headers:{...privateHeaders,'Content-Type':doc.mime,'Content-Disposition':`attachment; filename="service-document-${documentId}.${ext}"`}});
  }
  const snapshot=await centralRead(actor,parsed.requestId,parsed.payload);
  if(view==='slip'){
   if(!parsed.requestId||snapshot.orders.length!==1||snapshot.orders[0].id!==parsed.requestId||Array.isArray(snapshot.config))throw new AccessError(400,'EXACT_MEDICAL_REQUEST_REQUIRED');
   const mode=q.get('mode')||'draft';if(mode!=='draft'&&mode!=='issued')throw new AccessError(400,'INVALID_SLIP_MODE');
   const {generateMedicalReferralPdf,CentralPdfError}=await import('@/lib/central-services/pdf');
   const pdf=await generateMedicalReferralPdf({order:snapshot.orders[0],config:snapshot.config,mode}).catch(error=>{
    if(error instanceof CentralPdfError&&['MASTER_HOLD','PAYMENT_REFUNDED','FEE_REJECTED','MEDICAL_FEE_SUBMISSION_REQUIRED','PASSPORT_COPY_REQUIRED','MEDICAL_CLINIC_SETUP_REQUIRED','CENTRAL_SERVICES_DISABLED'].includes(error.code))throw new AccessError(409,error.code);
    throw error;
   });
   return new Response(new Uint8Array(pdf),{headers:{...privateHeaders,'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="medical-referral-${parsed.requestId}.pdf"`}});
  }
  if(view!=='requests')throw new AccessError(400,'INVALID_VIEW');
  return Response.json(snapshot,{headers:privateHeaders});
 }catch(error){return fail(error);}
}
export async function POST(request:Request){
 try{
  const {company}=parseCentralQuery(new URL(request.url).searchParams),actor=await centralServiceAccess(company,request);
  if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
   const bytes=await readBody(request,centralDocumentMaxBytes+100000);
   const form=await new Response(bytes as unknown as BodyInit,{headers:{'Content-Type':request.headers.get('content-type')!}}).formData();
   const id=form.get('requestId'),revision=form.get('expectedRevision'),kind=form.get('kind'),key=form.get('idempotencyKey'),file=form.get('file');
   const formKeys=[...form.keys()];
   if(formKeys.length!==5||new Set(formKeys).size!==5||formKeys.some(k=>!['requestId','expectedRevision','kind','idempotencyKey','file'].includes(k))||!centralUUID(id)||!centralUUID(key)||typeof revision!=='string'||!/^[1-9]\d{0,14}$/.test(revision)||!Number.isSafeInteger(Number(revision))||!['passport_copy','payment_slip'].includes(String(kind))||!(file instanceof File)||file.size>centralDocumentMaxBytes)throw new AccessError(400,'INVALID_DOCUMENT_UPLOAD');
   const result=await centralUpload(actor,request,{requestId:id,expectedRevision:Number(revision),kind:kind as 'passport_copy'|'payment_slip',idempotencyKey:key,bytes:new Uint8Array(await file.arrayBuffer())});
   return Response.json(result,{headers:privateHeaders});
  }
  const envelope=parseCentralEnvelope(await readJson(request,16384));
  return Response.json(await centralCommand(actor,envelope,request),{headers:privateHeaders});
 }catch(error){return fail(error);}
}
