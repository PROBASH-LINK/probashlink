import 'server-only';
import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readBody} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {GROUP_IMAGE_MAX_BYTES} from './group-image-policy';
import {GROUP_IMAGE_BUCKET,GroupImageError,readGroupImage,sendGroupImage,type GroupImagePorts} from './group-image-service';

function companyFrom(request:Request):CompanyId {
 const company=new URL(request.url).searchParams.get('company');
 if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 return company;
}
function imageFailure(error:unknown){return accessFailure(error instanceof GroupImageError?new AccessError(error.status,error.code):error);}
function rpcFailure(error:{code?:string;message?:string}):never {
 if(error.code==='42501')throw new AccessError(403,'GROUP_IMAGE_ACCESS_DENIED');
 const message=error.message||'';
 if(/IMAGE_UPLOAD_EXPIRED/.test(message))throw new AccessError(410,'IMAGE_UPLOAD_EXPIRED');
 if(/CONFLICT/.test(message))throw new AccessError(409,'IMAGE_REQUEST_CONFLICT');
 if(/RATE_LIMITED/.test(message))throw new AccessError(429,'IMAGE_RATE_LIMITED');
 if(/NOT_FOUND/.test(message))throw new AccessError(404,'IMAGE_NOT_FOUND');
 if(error.code==='22023')throw new AccessError(400,'INVALID_IMAGE_INPUT');
 throw new AccessError(503,'GROUP_IMAGES_UNAVAILABLE');
}
async function imagePorts(request:Request){
 const company=companyFrom(request),write=request.method==='POST';
 if(write&&previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
 const actor=company==='alislah'
  ?await requirePermission('portal.management',request)
  :await (async()=>{requireCompanyWorkspaces();return requireCompanyAccess(company,request);})();
 if(company==='alislah'&&process.env.CHAT_TEAM_ENABLED==='false')throw new AccessError(503,'TEAM_CHAT_DISABLED');
 if(write&&company!=='alislah'&&process.env.COMPANY_GROUP_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
 const config=await authConfiguration();
 if(write&&config.preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const organizationId='organizationId' in actor?actor.organizationId:null;
 const headers={apikey:config.key,Authorization:`Bearer ${session.access_token}`};
 const rpc:GroupImagePorts['rpc']=async(action,data)=>{
  const response=await actor.supabase.rpc('app_staff_group_image',{p_company:company,p_action:action,p_data:data,p_org:organizationId}).abortSignal(AbortSignal.any([request.signal,AbortSignal.timeout(20_000)]));
  if(response.error)rpcFailure(response.error);
  if(!response.data||response.data.company!==company)throw new AccessError(503,'GROUP_IMAGES_UNAVAILABLE');
  return response.data;
 };
 const download:GroupImagePorts['download']=async path=>{
  const upstream=await fetch(`${config.url}/storage/v1/object/authenticated/${GROUP_IMAGE_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`,{headers,cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(20_000)])});
  if(!upstream.ok)throw new AccessError(upstream.status===403||upstream.status===404?404:503,'IMAGE_UNAVAILABLE');
  return readBody(new Request(request.url,{method:'POST',body:upstream.body,headers:{'content-length':upstream.headers.get('content-length')||''},duplex:'half'} as RequestInit),GROUP_IMAGE_MAX_BYTES);
 };
 const upload:GroupImagePorts['upload']=async(path,bytes,mime)=>{
  const response=await fetch(`${config.url}/storage/v1/object/${GROUP_IMAGE_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`,{method:'POST',headers:{...headers,'Content-Type':mime,'Cache-Control':'max-age=0','x-upsert':'false'},body:new Uint8Array(bytes),cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(20_000)])});
  return response.ok;
 };
 return {company,ports:{rpc,download,upload}};
}
export async function listStaffGroupImages(request:Request){
 try{
  const raw=new URL(request.url).searchParams.get('ids')||'';
  const ids=raw?raw.split(','):[];
  if(ids.length>50||ids.some(id=>!isUuid(id)))throw new AccessError(400,'INVALID_IMAGE_MESSAGES');
  const {company,ports}=await imagePorts(request);
  const value=await ports.rpc('list',{ids:[...new Set(ids)]});
  if(!Array.isArray(value.images))throw new AccessError(503,'GROUP_IMAGES_UNAVAILABLE');
  return Response.json({company,images:value.images},{headers:privateHeaders});
 }catch(error){return imageFailure(error);}
}
export async function postStaffGroupImage(request:Request){
 try{
  const {company,ports}=await imagePorts(request);
  const contentType=request.headers.get('content-type')||'';
  if(!/^multipart\/form-data;\s*boundary=/i.test(contentType))throw new AccessError(415,'IMAGE_FORM_REQUIRED');
  const raw=await readBody(request,GROUP_IMAGE_MAX_BYTES+65536);
  let form:FormData;
  try{form=await new Response(new Uint8Array(raw),{headers:{'content-type':contentType}}).formData();}catch{throw new AccessError(400,'INVALID_IMAGE_FORM');}
  if([...form.keys()].some(key=>!['file','body','requestId'].includes(key))||['file','body','requestId'].some(key=>form.getAll(key).length!==1))throw new AccessError(400,'INVALID_IMAGE_FORM');
  const file=form.get('file'),body=form.get('body'),requestId=form.get('requestId');
  if(!(file instanceof File)||typeof body!=='string'||typeof requestId!=='string')throw new AccessError(400,'INVALID_IMAGE_FORM');
  const fileName=file.name.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,120)||'image';
  const result=await sendGroupImage({bytes:new Uint8Array(await file.arrayBuffer()),mime:file.type,fileName,body,requestId},ports);
  return Response.json({company,message:result.message,image:result.image},{headers:privateHeaders});
 }catch(error){return imageFailure(error);}
}
export async function getStaffGroupImage(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_IMAGE_ID');
  const {ports}=await imagePorts(request);
  const {bytes,image}=await readGroupImage(id,ports);
  const extension=image.mime_type==='image/png'?'png':image.mime_type==='image/webp'?'webp':'jpg';
  return new Response(new Uint8Array(bytes),{headers:{...privateHeaders,'Content-Type':image.mime_type,'Content-Length':String(bytes.length),'Content-Disposition':`inline; filename="staff-group-${id}.${extension}"`,'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }catch(error){return imageFailure(error);}
}
