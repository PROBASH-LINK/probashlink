import 'server-only';
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isUuid} from '@/lib/security/policy';

const TOKEN=/^[a-f0-9]{64}$/;
export function accountCapabilityHash(token:string){
 if(!TOKEN.test(token))throw Error('INVALID_ACCOUNT_CAPABILITY');
 return createHash('sha256').update('takamol-account:'+token).digest('hex');
}
function key(){const value=process.env.TAKAMOL_ACCOUNT_KEY_V1??'',bytes=Buffer.from(value,'base64');if(bytes.length!==32||bytes.toString('base64')!==value)throw Error('ACCOUNT_KEY_NOT_CONFIGURED');return bytes;}
function binding(jobId:string){if(!isUuid(jobId))throw Error('INVALID_ACCOUNT_JOB');return Buffer.from(JSON.stringify(['takamol-account-link','alislah',jobId]));}
export function sealAccountCapability(token:string,jobId:string){
 if(!TOKEN.test(token))throw Error('INVALID_ACCOUNT_CAPABILITY');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);cipher.setAAD(binding(jobId));
 const data=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
 return JSON.stringify({v:1,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')});
}
export function openAccountCapability(payload:string,jobId:string){
 try{
  if(typeof payload!=='string'||payload.length>1024)throw Error();
  const v=JSON.parse(payload);if(v.v!==1)throw Error();
  const iv=Buffer.from(v.iv,'base64'),tag=Buffer.from(v.tag,'base64'),data=Buffer.from(v.data,'base64');
  if(iv.length!==12||tag.length!==16||data.length!==64)throw Error();
  const cipher=createDecipheriv('aes-256-gcm',key(),iv);cipher.setAAD(binding(jobId));cipher.setAuthTag(tag);
  const token=Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8');if(!TOKEN.test(token))throw Error();return token;
 }catch{throw Error('ACCOUNT_CAPABILITY_INVALID');}
}

/** A server-owned pending IT notice is the only issuance authority. Never called by a guest route. */
export async function issueNoticeAccountCapability(service:SupabaseClient,noticeId:string,jobId:string){
 if(process.env.TAKAMOL_ACCOUNT_LINK_ENABLED!=='true'||!isUuid(noticeId)||!isUuid(jobId))throw Error('ACCOUNT_LINK_NOT_ENABLED');
 const candidate=randomBytes(32).toString('hex');
 const result=await service.rpc('app_takamol_account_link_issue',{p_notice:noticeId,p_hash:accountCapabilityHash(candidate),p_token_ciphertext:sealAccountCapability(candidate,jobId)});
 const value=result.data;
 if(result.error||!value||!isUuid(value.id)||value.jobId!==jobId||!TOKEN.test(value.tokenHash)||typeof value.tokenCiphertext!=='string'||!Number.isFinite(Date.parse(value.expiresAt))||Date.parse(value.expiresAt)<=Date.now())throw Error('ACCOUNT_LINK_ISSUE_FAILED');
 const token=openAccountCapability(value.tokenCiphertext,jobId);
 if(accountCapabilityHash(token)!==value.tokenHash)throw Error('ACCOUNT_LINK_BINDING_INVALID');
 return {token,hash:value.tokenHash,expiresAt:value.expiresAt as string};
}

export async function noticeAccountCapabilityReady(service:SupabaseClient,hash:string,jobId:string){
 if(!TOKEN.test(hash)||!isUuid(jobId))return false;
 const result=await service.rpc('app_takamol_account_link_context',{p_hash:hash});
 return !result.error&&result.data?.status==='ready'&&result.data.id===jobId&&result.data.company==='alislah'&&result.data.stage==='account_pending';
}
