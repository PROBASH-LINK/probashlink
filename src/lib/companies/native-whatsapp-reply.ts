import 'server-only';
import type {requireCompanyAccess} from './access';
import {companyServices} from './catalog';
import {nativeWhatsAppRepliesEnabled} from './inbox-readonly-mode';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson,textField} from '@/lib/security/http';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';

type Actor = Awaited<ReturnType<typeof requireCompanyAccess>>;
const reply = (data:object, status=200) => Response.json(data,{status,headers:privateHeaders});

export async function nativeWhatsAppReply(request:Request, actor:Actor, transport:typeof fetch=fetch) {
  const {company,profile,supabase,user}=actor;
  const {pathname,searchParams}=new URL(request.url);
  if (pathname !== '/api/companies/'+company+'/send') throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  const read=request.method==='GET';
  if (!read && request.method!=='POST') throw new AccessError(405,'METHOD_NOT_ALLOWED');
  const validQuery=read ? searchParams.size===1 && searchParams.has('conversation') :
    searchParams.size===0 || (searchParams.size===1 && searchParams.get('channel')==='whatsapp');
  if (!validQuery) throw new AccessError(400,'INVALID_INPUT');
  const input=read ? null : await readJson(request,18_000);
  const conversationId=read ? searchParams.get('conversation') : input?.conversationId;
  if (!isUuid(conversationId) || (input && (!isUuid(input.requestId) ||
      Object.keys(input).some(k=>!['conversationId','requestId','body'].includes(k))))) throw new AccessError(400,'INVALID_INPUT');
  const message=input ? textField(input.body,4096) : null;
  const capability=(canReply:boolean)=>reply({company,conversationId,canReply});
  if (!nativeWhatsAppRepliesEnabled(company) || profile.identityScope!=='company') {
    if (read) return capability(false);
    throw new AccessError(403,'COMPANY_DATA_WRITES_DISABLED');
  }

  const config=await authConfiguration();
  if (config.preview || config.url!==ownerPilotOrigin) throw new AccessError(503,'CENTRAL_CHANNEL_NOT_CONFIGURED');
  const sessionResult=await supabase.auth.getSession();
  const session=sessionResult.data.session;
  if (sessionResult.error || !session?.access_token || session.user.id!==user.id)
    throw new AccessError(authenticationFailureStatus(sessionResult.error),'SIGN_IN_REQUIRED');
  const identity=await supabase.auth.getUser(session.access_token);
  if (identity.error || identity.data.user?.id!==user.id)
    throw new AccessError(authenticationFailureStatus(identity.error),'SIGN_IN_REQUIRED');
  const {data,error}=await supabase.rpc('app_my_native_whatsapp_reply_v2',{p_company:company,p_conversation:conversationId});
  if (error || typeof data!=='boolean') throw new AccessError(error?.code==='42501'?403:503,'NATIVE_REPLY_UNAVAILABLE');
  if (read) return capability(data);
  if (data!==true) throw new AccessError(403,'NATIVE_REPLY_NOT_PERMITTED');

  // The existing Edge worker independently checks the caller, locks its native thread,
  // resolves the recipient and persists the request and provider outcome.
  const target=config.url+'/functions/v1/'+companyServices[company].functionPrefix+'-whatsapp/send';
  try {
    const result=await transport(target,{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40_000),
      headers:{apikey:config.key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({conversationId,requestId:input!.requestId,body:message}),
    });
    const receipt=await result.json();
    if (receipt?.company===company && result.ok && ['accepted','sent','delivered','read'].includes(receipt.state))
      return reply({company,state:receipt.state});
    if (receipt?.company===company && receipt.state==='failed' && (result.ok || result.status===502))
      return reply({company,state:'failed'},502);
    if ([400,401,403,409,422].includes(result.status) && !receipt?.state &&
        (receipt?.company===undefined || receipt.company===company) &&
        ['INVALID_INPUT','SIGN_IN_REQUIRED','ACCESS_DENIED','COMPANY_ACCESS_DENIED','CHANNEL_NOT_READY','RESPONSE_WINDOW_CLOSED'].includes(receipt?.error))
      return reply({company,error:receipt.error},result.status);
  } catch {
    // A timeout or unreadable receipt can follow provider acceptance.
  }
  return reply({company,state:'uncertain'},202);
}
