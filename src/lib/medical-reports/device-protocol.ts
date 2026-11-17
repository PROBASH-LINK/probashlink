import {createPublicKey,verify} from 'node:crypto';
import {isUuid} from '@/lib/security/policy';

export type MedicalPublicKey={kty:'EC';crv:'P-256';x:string;y:string};
export type MedicalDeviceEnvelope={version:1;operation:'pair'|'presence'|'claim'|'complete';deviceId:string;nonce:string;signedAt:string;payload:Record<string,unknown>;signature:string};
export const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
export function canonicalJson(value:unknown):string {
 if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'&&Number.isSafeInteger(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonicalJson).join(',')+']';
 if(record(value))return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(value[k])).join(',')+'}';
 throw Error('MEDICAL_INVALID_INPUT');
}
export function medicalPublicKey(value:unknown):value is MedicalPublicKey {
 return record(value)&&Object.keys(value).length===4&&value.kty==='EC'&&value.crv==='P-256'&&
  [value.x,value.y].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)&&Buffer.from(v,'base64url').length===32);
}
export function deviceEnvelope(value:unknown,now=Date.now()):value is MedicalDeviceEnvelope {
 if(!record(value)||Object.keys(value).sort().join(',')!=='deviceId,nonce,operation,payload,signature,signedAt,version'||value.version!==1||
  !['pair','presence','claim','complete'].includes(String(value.operation))||!isUuid(value.deviceId)||!isUuid(value.nonce)||
  typeof value.signedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.signedAt)||
  !Number.isFinite(Date.parse(value.signedAt))||Math.abs(now-Date.parse(value.signedAt))>60_000||
  typeof value.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(value.signature)||!record(value.payload))return false;
 if(value.operation==='pair')return Object.keys(value.payload).length===1&&medicalPublicKey(value.payload.publicKey);
 if(value.operation==='presence'||value.operation==='claim')return Object.keys(value.payload).length===0;
 return true;
}
/** A paired-device signature authenticates the capture device, not Wafid itself. */
export function verifyDeviceEnvelope(envelope:MedicalDeviceEnvelope,key:unknown):boolean {
 if(!medicalPublicKey(key))return false;
 try {
  const {signature,...unsigned}=envelope;
  return verify('sha256',Buffer.from(canonicalJson(unsigned)),{key:createPublicKey({key,format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url'));
 }catch{return false;}
}
