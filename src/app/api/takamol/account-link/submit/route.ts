import {AccessError} from '@/lib/security/access';
import {readJson} from '@/lib/security/http';
import {sealTakamolAccount} from '@/lib/takamol/account-crypto';
import {accountLinkService,accountLinkHash,accountLinkContext,accountLinkRpcFailure,accountLinkFailure,accountLinkHeaders} from '@/lib/takamol/account-link-server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const service=accountLinkService(request),body=await readJson(request,4096);
 if(Object.keys(body).length!==4||Object.keys(body).some(k=>!['token','revision','email','password'].includes(k))||!Number.isSafeInteger(body.revision)||Number(body.revision)<1||typeof body.email!=='string'||typeof body.password!=='string')throw new AccessError(400,'INVALID_ACCOUNT');
 const hash=accountLinkHash(body.token,'submit');
 const {data,error}=await service.rpc('app_takamol_account_link_context',{p_hash:hash});if(error)accountLinkRpcFailure(error);
 const context=accountLinkContext(data);
 if(context.status==='submitted')return Response.json({status:'submitted'},{headers:accountLinkHeaders});
 if(context.revision!==body.revision)throw new AccessError(409,'ACCOUNT_LINK_CHANGED');
 const key=process.env.TAKAMOL_ACCOUNT_KEY_V1;
 if(!key||Buffer.from(key,'base64').length!==32||Buffer.from(key,'base64').toString('base64')!==key)throw new AccessError(503,'TAKAMOL_KEY_NOT_CONFIGURED');
 let encrypted:string;
 try{encrypted=sealTakamolAccount({email:body.email.trim(),password:body.password},{company:context.company,jobId:context.id},key);}catch{throw new AccessError(400,'INVALID_ACCOUNT');}
 const result=await service.rpc('app_takamol_account_link_submit',{p_hash:hash,p_revision:body.revision,p_payload:encrypted,p_key_version:'v1'});
 if(result.error)accountLinkRpcFailure(result.error);
 if(result.data?.status!=='submitted')throw new AccessError(503,'ACCOUNT_LINK_UNAVAILABLE');
 return Response.json({status:'submitted'},{headers:accountLinkHeaders});
}catch(error){return accountLinkFailure(error);}}
