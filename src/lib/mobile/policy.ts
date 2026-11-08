import {isCompanyId} from '@/lib/companies/catalog';
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
export const mobileOrigin='https://probashlink.com';
/** Legacy installed apps remain valid during the verified domain transition. */
export function mobileRequestOrigin(value:string):string|null{
 try{
  if(/[\\\u0000-\u0020\u007f]/.test(value))return null;
  const url=new URL(value);
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
   ['probashlink.com','alislahint.com'].includes(url.hostname)?url.origin:null;
 }catch{return null;}
}
export function mobileCallbackFor(requestUrl:string){
 const origin=mobileRequestOrigin(requestUrl);
 if(!origin)throw Error('INVALID_MOBILE_ORIGIN');
 // Keep PKCE/browser-secret cookies on the same trusted host that began OAuth.
 return `${origin}/mobile/auth/callback`;
}
export const proofPattern=/^[A-Za-z0-9_-]{43}$/;
export const verifierPattern=/^[A-Za-z0-9_-]{43,128}$/;
export function digest(value:string){return createHash('sha256').update(value).digest('base64url');}
export function secret(){return randomBytes(32).toString('base64url');}
export function returnUrl(ticket:string,challenge:string){
 if(!proofPattern.test(ticket)||!proofPattern.test(challenge))throw Error('INVALID_RETURN');
 return `probashlink://auth/callback?ticket=${ticket}&state=${challenge}`;
}
export function key(value:string|undefined){
 if(!value||!/^[0-9a-f]{64}$/i.test(value))throw Error('MOBILE_NOT_CONFIGURED');
 return Buffer.from(value,'hex');
}
export function seal(value:unknown,encryptionKey:Buffer){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey,iv);
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
}
export function unseal(value:string,encryptionKey:Buffer):unknown{
 const buffer=Buffer.from(value,'base64url');
 if(buffer.length<29||buffer.length>24000)throw Error('INVALID_HANDOFF');
 const decipher=createDecipheriv('aes-256-gcm',encryptionKey,buffer.subarray(0,12));
 decipher.setAuthTag(buffer.subarray(12,28));
 return JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)),decipher.final()]).toString('utf8'));
}
export function validDevice(value:unknown):value is {installation:string;proof:string;platform:'android'|'ios';token:string}{
 if(!value||typeof value!=='object')return false;
 const v=value as Record<string,unknown>;
 return typeof v.installation==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v.installation)&&
 typeof v.proof==='string'&&proofPattern.test(v.proof)&&typeof v.token==='string'&&
 (v.platform==='android'?/^[A-Za-z0-9_:.-]{20,4096}$/.test(v.token):v.platform==='ios'&&/^[0-9a-f]{64}$/i.test(v.token));
}
export function safeNotificationPath(company:unknown,conversation:unknown){
 if(!isCompanyId(company)||typeof conversation!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(conversation))return null;
 return company==='alislah'?`/management/dashboard/whatsapp-chat?conversation=${conversation}`:`/management/companies/${company}?module=leads&conversation=${conversation}`;
}
export function safeLeadNotificationPath(company:unknown,lead:unknown){
 if(!isCompanyId(company)||typeof lead!=='string'||!/^[1-9]\d{0,15}$/.test(lead)||!Number.isSafeInteger(Number(lead)))return null;
 return company==='alislah'?`/management/dashboard/whatsapp-chat?view=leads&lead=${lead}`:`/management/companies/${company}?module=leads&view=leads&lead=${lead}`;
}
export function safeNoticeNotificationPath(company:unknown,notice:unknown){
 if(!isCompanyId(company)||typeof notice!=='string'||!/^[1-9]\d{0,15}$/.test(notice)||!Number.isSafeInteger(Number(notice)))return null;
 return `/mobile/notifications?company=${company}&notice=${notice}`;
}
// Conservative preview filter: generic alerts are used whenever sensitive-looking text is present.
export function notificationPreview(value:unknown){
 if(typeof value!=='string')return null;
 const text=value.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim();
 if(!text||/[\p{N}]/u.test(text)||/passport|পাসপোর্ট|medical|মেডিকেল|স্বাস্থ্য|pregnan|diagnos|disease|blood|payment|টাকা|পেমেন্ট|বেতন|salary|account|bank|ব্যাংক|receipt|invoice|amount|visa|ভিসা|identity|id\b|otp|password|pin\b|https?:|www\.|@/iu.test(text))return null;
 return Array.from(text).slice(0,140).join('');
}
