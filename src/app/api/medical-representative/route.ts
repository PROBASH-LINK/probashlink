import {createHash} from 'node:crypto';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
export const dynamic='force-dynamic';
const representativeHeaders={...privateHeaders,Vary:'Authorization'};
function token(request:Request){const raw=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')??'')?.[1];if(!raw)throw new AccessError(401,'REPRESENTATIVE_ACCESS_DENIED');return createHash('sha256').update(raw).digest('hex');}
function id(value:unknown){const n=typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)?Number(value):value;if(!Number.isSafeInteger(n)||Number(n)<1)throw new AccessError(400,'INVALID_REPRESENTATIVE_INPUT');return Number(n);}
async function call(name:string,args:Record<string,unknown>){const r=await passportReaderService().rpc(name,args);if(r.error){const errors=['REPRESENTATIVE_ACCESS_DENIED','REPRESENTATIVE_RATE_LIMIT','REPRESENTATIVE_RECORD_NOT_FOUND','INVALID_WORKFLOW_DATE','WORKFLOW_CHANGED','PASSPORT_ATTACHMENT_MISSING','REPRESENTATIVE_PAGE_LIMIT'];throw new AccessError(r.error.code==='42501'?403:r.error.code==='P0429'?429:r.error.code==='PT404'?404:r.error.code==='PT409'?409:r.error.code==='22023'?400:503,errors.includes(r.error.message)?r.error.message:'REPRESENTATIVE_UNAVAILABLE');}return r.data;}
export async function GET(request:Request){try{
 const hash=token(request),q=new URL(request.url).searchParams;
 if([...q.keys()].some(k=>!['file','source'].includes(k)||q.getAll(k).length!==1)||(q.has('source')&&(q.get('source')!=='legacy'||!q.has('file'))))throw new AccessError(400,'INVALID_REPRESENTATIVE_INPUT');
 if(!q.has('file')){const data=await call('app_medical_representative_records',{p_hash:hash});const legacy=await call('app_medical_representative_legacy_records',{p_hash:hash});if(!data||!Array.isArray(data.records)||!Array.isArray(legacy)||data.records.length+legacy.length>1000)throw new AccessError(503,'INVALID_REPRESENTATIVE_RESPONSE');return Response.json({...data,records:[...data.records,...legacy]},{headers:representativeHeaders});}
 const fileRpc=q.get('source')==='legacy'?'app_medical_representative_legacy_file':'app_medical_representative_file';
 const recordId=id(q.get('file')),v=await call(fileRpc,{p_hash:hash,p_id:recordId});
 if(!v||!['medical-center-slips','passport-reader-private','medical-representative-private'].includes(v.bucket)||!/^alislah\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(v.path)||!['application/pdf','image/jpeg','image/png','image/webp'].includes(v.mime)||!Number.isSafeInteger(v.size)||v.size<1||v.size>5242880||!/^[a-f0-9]{64}$/.test(v.sha256)||typeof v.filename!=='string'||!/^[A-Za-z0-9_.-]{1,150}$/.test(v.filename))throw new AccessError(503,'INVALID_REPRESENTATIVE_FILE');
 const f=await passportReaderService().storage.from(v.bucket).download(v.path);if(f.error||!f.data)throw new AccessError(503,'FILE_UNAVAILABLE');
 const bytes=new Uint8Array(await f.data.arrayBuffer());await validatePassportReaderBytes(bytes,{byte_size:v.size,mime_type:v.mime});if(createHash('sha256').update(bytes).digest('hex')!==v.sha256)throw new AccessError(503,'FILE_CHANGED');
 // Recheck token and FIT state after loading bytes; never return a Storage URL.
 const fresh=await call(fileRpc,{p_hash:hash,p_id:recordId});if(fresh?.path!==v.path||fresh?.sha256!==v.sha256)throw new AccessError(409,'FILE_CHANGED');
 return new Response(bytes,{headers:{...representativeHeaders,'Content-Type':v.mime,'Content-Disposition':`inline; filename="${v.filename}"`,'Content-Security-Policy':"sandbox; default-src 'none'"}});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 const hash=token(request);if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
 const v=await readJson(request,1024);if(Object.keys(v).some(k=>!['id','revision','reportDate','source'].includes(k))||(v.source!==undefined&&v.source!=='legacy')||!Number.isSafeInteger(v.revision)||Number(v.revision)<1||typeof v.reportDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.reportDate))throw new AccessError(400,'INVALID_REPRESENTATIVE_INPUT');
 return Response.json(await call(v.source==='legacy'?'app_medical_representative_legacy_update':'app_medical_representative_update',{p_hash:hash,p_id:id(v.id),p_revision:v.revision,p_report_date:v.reportDate}),{headers:representativeHeaders});
}catch(e){return accessFailure(e);}}
