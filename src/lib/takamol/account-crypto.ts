import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
/** Server-only caller required. Key must come from a deployment secret, never NEXT_PUBLIC.
 * AAD binds the ciphertext to company/job; copying it to another record must fail. */
export type AccountBinding={company:string;jobId:string};
function aad(b:AccountBinding){if(!/^[a-z0-9_-]{1,40}$/.test(b.company)||!/^[a-f0-9-]{36}$/i.test(b.jobId))throw Error('INVALID_ACCOUNT_BINDING');return Buffer.from(JSON.stringify([b.company,b.jobId]))}
function key(v:string){const b=Buffer.from(v,'base64');if(b.length!==32||b.toString('base64')!==v)throw Error('ACCOUNT_KEY_NOT_CONFIGURED');return b}
function account(v:{email:string;password:string}){if(typeof v.email!=='string'||!/^\S+@\S+\.\S+$/.test(v.email)||v.email.length>254||typeof v.password!=='string'||!v.password||v.password.length>1024)throw Error('INVALID_ACCOUNT');return v}
export function sealTakamolAccount(value:{email:string;password:string},binding:AccountBinding,keyBase64:string){
 account(value);const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(keyBase64),iv);c.setAAD(aad(binding));const data=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);
 return JSON.stringify({v:1,iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')});
}
export function openTakamolAccount(payload:string,binding:AccountBinding,keyBase64:string){
 const k=key(keyBase64);try{if(payload.length>16384)throw Error();const v=JSON.parse(payload);if(v.v!==1)throw Error();const iv=Buffer.from(v.iv,'base64'),tag=Buffer.from(v.tag,'base64');if(iv.length!==12||tag.length!==16)throw Error();
 const c=createDecipheriv('aes-256-gcm',k,iv);c.setAAD(aad(binding));c.setAuthTag(tag);return account(JSON.parse(Buffer.concat([c.update(Buffer.from(v.data,'base64')),c.final()]).toString('utf8')));
 }catch{throw Error('ACCOUNT_CIPHERTEXT_INVALID')}
}
