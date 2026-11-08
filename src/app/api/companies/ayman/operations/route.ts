import {requireCompanyAccess} from '@/lib/companies/access';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
export const dynamic='force-dynamic';export const maxDuration=120;
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
 requireCompanyWorkspaces();const actor=await requireCompanyAccess('ayman',request);
 if(request.method==='POST'&&process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
 const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const target=new URL(companyFunctionUrl('ayman','workspace'));target.searchParams.set('view','operations');
 if(request.method==='GET'){const query=new URL(request.url).searchParams;for(const k of ['view','id','search','page']){const value=query.get(k);if(value!==null)target.searchParams.set(k==='view'?'resource':k,value);}}
 const headers:Record<string,string>={Authorization:`Bearer ${session.access_token}`};let body:BodyInit|undefined;
 if(request.method==='POST'){
 const key=request.headers.get('Idempotency-Key')||'';if(!/^[0-9a-f-]{36}$/i.test(key))throw new AccessError(400,'INVALID_INPUT');headers['Idempotency-Key']=key;
 if(request.headers.get('content-type')?.startsWith('multipart/form-data')){if(Number(request.headers.get('content-length')||0)>5300000)throw new AccessError(413,'INVALID_DOCUMENT');const form=await request.formData(),file=form.get('file');if(!(file instanceof File)||file.size>5242880)throw new AccessError(413,'INVALID_DOCUMENT');body=form;}
 else{if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');body=await request.text();if(body.length>16000)throw new AccessError(400,'INVALID_INPUT');headers['Content-Type']='application/json';}
 }
 const response=await fetch(target,{method:request.method,headers,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(70000)});const value=await response.json();
 if(!response.ok){
 const code=value&&typeof value==='object'&&!Array.isArray(value)&&typeof value.error==='string'&&/^[A-Z][A-Z0-9_]{1,99}$/.test(value.error)?value.error:'COMPANY_OPERATIONS_UNAVAILABLE';
 throw new AccessError(response.status>=400&&response.status<=599?response.status:503,code);
 }
 if(!value||typeof value!=='object'||Array.isArray(value)||value.company!=='ayman')throw new AccessError(503,'COMPANY_RESPONSE_NOT_VERIFIED');
 return Response.json(value,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle,POST=handle;
