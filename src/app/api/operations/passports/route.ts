import {AccessError,accessFailure} from '@/lib/security/access';
import {operationsBusinessClient} from '@/lib/operations/business-client';
import {operationDocumentUrl} from '@/lib/operations/passport-document';
import {verifiedThawabetOperationsPage} from '@/lib/operations/thawabet-passport-rehearsal';
import {isCompanyId} from '@/lib/companies/catalog';
import {isUuid} from '@/lib/security/policy';
import {readJson,privateHeaders} from '@/lib/security/http';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
function failure(error:{code?:string;message?:string}){return new AccessError(error.code==='42501'?403:error.code==='PT409'?409:error.code==='22023'?400:503,['RECORD_CHANGED','PASSPORT_ALREADY_EXISTS'].includes(error.message??'')?error.message!:'PASSPORT_REQUEST_FAILED');}
export async function GET(request:Request) {
 try {
  const q=new URL(request.url).searchParams, company=q.get('company'), view=q.get('view')??'list';
  const page=q.get('page')??'0', id=q.get('id');
  if(!isCompanyId(company)||!['list','workflow','record'].includes(view)||!/^\d{1,5}$/.test(page)||
     id!==null&&(!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id)))||
     [...q.keys()].some(k=>!['company','view','page','search','status','staff','id'].includes(k)||q.getAll(k).length!==1))
   throw new AccessError(400,'INVALID_FILTER');
  const params={p_company:company,p_view:view,p_page:Number(page),p_search:q.get('search')??'',
   p_status:q.get('status')??'All',p_staff:q.get('staff')??'',p_id:id?Number(id):null};
  const client=await operationsBusinessClient(company,request);
  const rehearsal=company==='thawabet'&&previewRuntime(process.env);
  if(rehearsal&&(view==='record'||id!==null||view==='workflow'&&params.p_page!==0))throw new AccessError(503,'OPERATIONS_DESTINATION_PENDING');
  const {data,error}=await client.rpc('app_operations_passport_page',params);
  if(rehearsal&&(view==='list'||view==='workflow')){
   if(error)throw failure(error);
   const verified=verifiedThawabetOperationsPage(data,view,params.p_page);
   if(!verified)throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
   return Response.json(verified,{headers:privateHeaders});
  }
  if(error)throw failure(error);
  if(data?.company!==company)throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
  if(view==='record'){
   const record=data.passport;
   if(!id||String(record?.id)!==id)throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
   const raw=record.passport_scan;
   if(typeof raw==='string'&&!/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(raw)){
    const gateway=operationDocumentUrl(raw,{company,id,field:'passport_scan'});
    // The existing UI resolves an opaque agency document reference through its authenticated record route.
    const scan=gateway?.startsWith('/api/operations/document?')?raw:gateway;
    return Response.json({...data,passport:{...record,passport_scan:scan}},{headers:privateHeaders});
   }
   return Response.json(data,{headers:privateHeaders});
  }
  if(company==='alislah')return Response.json(data,{headers:privateHeaders});
  const writes=process.env.PROBASHLINK_DATABASE_MODE==='central'
    ?process.env.PROBASHLINK_CENTRAL_WRITES_ENABLED:process.env[company.toUpperCase()+'_DATA_WRITES_ENABLED'];
  const allowWrites=writes==='true'&&
   !previewRuntime(process.env)&&process.env.VERCEL_ENV!=='preview'&&!(await authConfiguration()).preview;
  const cap=allowWrites?await client.rpc('app_operations_attachment_capabilities',{p_company:company}):null;
  const grants=!cap?.error&&cap?.data?.company===company?cap.data:null;
  return Response.json({...data,operationsScanReady:grants?.scan===true,operationsRegistrationReady:grants?.registration===true},{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
export async function POST(request:Request){
 try{
  const b=await readJson(request,7200000);
  if(!isCompanyId(b.company)||!Number.isSafeInteger(b.id)||Number(b.id)<=0||typeof b.expected!=='string'||
     !/^[a-f0-9]{32}$/.test(b.expected)||!b.input||typeof b.input!=='object'||Array.isArray(b.input)||
     Object.keys(b).some(k=>!['company','id','input','expected'].includes(k)))throw new AccessError(400,'INVALID_PASSPORT_EDIT');
  const client=await operationsBusinessClient(b.company,request);
  const patch=b.input as Record<string,unknown>;
  if(b.company!=='alislah'&&(Object.keys(patch).length!==1||!isUuid(patch.scan)))throw new AccessError(400,'INVALID_PASSPORT_FILE');
  const result=b.company==='alislah'
   ? await client.rpc('app_operations_passport_scan',{p_company:b.company,p_id:b.id,p_input:b.input,p_expected:b.expected})
   : await client.rpc('app_operations_passport_attach',{p_company:b.company,p_id:b.id,p_file:patch.scan,p_expected:b.expected});
  if(result.error)throw failure(result.error);
  if(result.data?.company!==b.company||String(result.data.id)!==String(b.id)||result.data.status!=='saved'||
     (b.company!=='alislah'&&result.data.fileId!==patch.scan))throw new AccessError(503,'OPERATIONS_RESPONSE_NOT_VERIFIED');
  return Response.json(result.data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
