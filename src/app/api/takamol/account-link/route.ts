import {AccessError} from '@/lib/security/access';
import {readJson} from '@/lib/security/http';
import {accountLinkService,accountLinkHash,accountLinkContext,accountLinkRpcFailure,accountLinkFailure,accountLinkHeaders} from '@/lib/takamol/account-link-server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const service=accountLinkService(request),body=await readJson(request,1024);
 if(Object.keys(body).length!==1)throw new AccessError(404,'ACCOUNT_LINK_UNAVAILABLE');
 const hash=accountLinkHash(body.token,'context');
 const {data,error}=await service.rpc('app_takamol_account_link_context',{p_hash:hash});if(error)accountLinkRpcFailure(error);
 const context=accountLinkContext(data);
 // The browser receives only the passenger fields required by this form.
 if(context.status==='submitted')return Response.json(context,{headers:accountLinkHeaders});
 return Response.json({status:'ready',id:context.id,name:context.name,passportNo:context.passportNo,stage:context.stage,revision:context.revision},{headers:accountLinkHeaders});
}catch(error){return accountLinkFailure(error);}}
