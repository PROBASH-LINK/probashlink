import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const emoji=new Set(['👍','❤️','😂','😮','😢','🙏','✅']);
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(request.method==='POST'&&process.env.COMPANY_GROUP_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const {data:{session},error}=await actor.supabase.auth.getSession();if(error||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const query=new URLSearchParams({view:'conversation-reactions'});let body:string|undefined;
  if(request.method==='GET'){
   const source=new URL(request.url).searchParams,conversation=source.get('conversation')||'',ids=(source.get('ids')||'').split(',');
   if([...source.keys()].some(key=>!['conversation','ids'].includes(key)||source.getAll(key).length!==1)||!uuid.test(conversation)||!ids.length||ids.length>200||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))throw new AccessError(400,'INVALID_REACTION_QUERY');
   query.set('conversation',conversation);query.set('ids',ids.join(','));
  }else{
   const raw=await request.text();if(raw.length>1000)throw new AccessError(400,'INVALID_INPUT');
   let value;try{value=JSON.parse(raw);}catch{throw new AccessError(400,'INVALID_INPUT');}
   if(!value||Array.isArray(value)||Object.keys(value).sort().join(',')!=='conversation,emoji,id'||!uuid.test(value.conversation)||!uuid.test(value.id)||(value.emoji!==null&&!emoji.has(value.emoji)))throw new AccessError(400,'INVALID_INPUT');
   body=JSON.stringify(value);
  }
  const response=await fetch(`${companyFunctionUrl(actor.company,'workspace')}?${query}`,{method:request.method,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  const value=await response.json();
  if(value?.company!==actor.company)throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  return Response.json(value,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle,POST=handle;
