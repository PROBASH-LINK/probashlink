import {companyBusinessData} from '@/lib/companies/business-data';
import {companyDocumentUrl} from '@/lib/companies/document-ticket';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess('thawabet',request);
  if(request.method==='POST'&&process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const {client,origin}=await companyBusinessData(actor,request);
  let value:Record<string,unknown>;
  if(request.method==='GET'){
   const q=new URL(request.url).searchParams,document=q.get('document');
   if(document&&!uuid.test(document))throw new AccessError(400,'INVALID_INPUT');
   const {data,error}=await client.rpc('thawabet_receipts_read',{p_view:document?'document':q.get('view')||'receipts',p_search:(q.get('search')||'').slice(0,80),p_page:Math.max(0,Math.min(100000,Number(q.get('page'))||0)),p_document:document});
   if(error) return Response.json({error:error.code==='42501'?'COMPANY_ACCESS_DENIED':'RECEIPTS_UNAVAILABLE'},{status:error.code==='42501'?403:503,headers});
   value=data;
   if(value?.company!=='thawabet')throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
   if(document){const {data:signed,error:signError}=await client.storage.from('thawabet-receipts').createSignedUrl(String(value.path),60);if(signError||!signed)throw new AccessError(403,'DOCUMENT_ACCESS_DENIED');return new Response(null,{status:302,headers:{...headers,Location:companyDocumentUrl('thawabet',signed.signedUrl,value.path,false,origin),'Referrer-Policy':'no-referrer'}});}
  }else{
   const key=request.headers.get('Idempotency-Key')||'';
   if(!uuid.test(key)||request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');
   const raw=await request.text();if(raw.length>16000)throw new AccessError(400,'INVALID_INPUT');
   let body;try{body=JSON.parse(raw);}catch{throw new AccessError(400,'INVALID_INPUT');}
   if(!body||typeof body!=='object'||Array.isArray(body)||!['receipt-create','receipt-approve','receipt-reject','document-ticket','document-finish'].includes(body.action)||!body.input||Array.isArray(body.input)||typeof body.input!=='object')throw new AccessError(400,'INVALID_INPUT');
   const {data,error}=await client.rpc('thawabet_receipts_save',{p_request_id:key,p_action:body.action,p_input:body.input});
   if(error){const allowed=['COMPANY_ACCESS_DENIED','OVERPAYMENT','BALANCE_REQUIRES_REVIEW','LEDGER_CLOSED_OR_INVALID_DATE','IDEMPOTENCY_CONFLICT','DUPLICATE_RECORD','REFERRAL_REQUIRES_REVIEW'];return Response.json({error:allowed.includes(error.message)?error.message:'RECEIPT_NOT_SAVED'},{status:error.code==='42501'?403:409,headers});}
   value=data;
   if(value?.company!=='thawabet')throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
   if(body.action==='document-ticket'){const {data:signed,error:signError}=await client.storage.from('thawabet-receipts').createSignedUploadUrl(String(value.path),{upsert:false});if(signError||!signed||signed.path!==value.path)throw new AccessError(503,'UPLOAD_UNAVAILABLE');value={...value,storageOrigin:origin,uploadUrl:companyDocumentUrl('thawabet',signed.signedUrl,value.path,true,origin)};}
  }
  if(value?.company!=='thawabet')throw new AccessError(503,'COMPANY_ACCESS_DENIED');
  return Response.json(value,{headers});
 }catch(error){return accessFailure(error);}
}
export const GET=handle,POST=handle;
