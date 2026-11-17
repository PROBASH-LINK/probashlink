import {createHmac,timingSafeEqual} from 'node:crypto';

export type PushWake = {nonce:string;issuedAt:number;sig:string};
const noncePattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The queue carries one short-lived signature, never a reusable server credential. */
export function verifyPushWake(value:unknown,secret:string|undefined,now=Date.now()):value is PushWake {
 if(!secret||!/^[0-9a-f]{64}$/.test(secret)||!value||typeof value!=='object'||Array.isArray(value))return false;
 const input=value as Record<string,unknown>;
 if(Object.keys(input).length!==3||typeof input.nonce!=='string'||!noncePattern.test(input.nonce)||
   typeof input.issuedAt!=='number'||!Number.isSafeInteger(input.issuedAt)||input.issuedAt<=0||
   typeof input.sig!=='string'||!/^[0-9a-f]{64}$/.test(input.sig)||!Number.isFinite(now))return false;
 const age=now-input.issuedAt;
 if(age< -5000||age>90000)return false;
 const expected=createHmac('sha256',secret).update(`${input.nonce}.${input.issuedAt}`,'utf8').digest();
 return timingSafeEqual(expected,Buffer.from(input.sig,'hex'));
}

/** Bound public endpoint input before parsing or contacting the database. */
export async function readPushWake(request:Request):Promise<unknown> {
 const length=request.headers.get('content-length');
 if(length&&(!/^\d+$/.test(length)||Number(length)>1024))throw Error('INVALID_WAKE');
 if(!request.body)throw Error('INVALID_WAKE');
 const reader=request.body.getReader();let size=0;const parts:Uint8Array[]=[];
 try{
  while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;
   if(size>1024){await reader.cancel();throw Error('INVALID_WAKE');}parts.push(chunk.value);}
  return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;
 }finally{reader.releaseLock();}
}
