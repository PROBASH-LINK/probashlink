import {isUuid} from '@/lib/security/policy';

export type MedicalBrowserDevice = {id:string;lastSeenAt:string|null;connected:boolean;revoked:boolean};
export type MedicalBrowserState = {runtime:'local_chrome';devices:MedicalBrowserDevice[]};
export const medicalBrowserPresenceMs = 120_000;

export function validMedicalBrowserState(value:unknown):value is MedicalBrowserState {
 const state=value as MedicalBrowserState;
 return Boolean(state&&state.runtime==='local_chrome'&&Array.isArray(state.devices)&&state.devices.length<=100&&
  new Set(state.devices.map(device=>device?.id)).size===state.devices.length&&state.devices.every(device=>
   device&&isUuid(device.id)&&typeof device.connected==='boolean'&&typeof device.revoked==='boolean'&&
   (device.lastSeenAt===null||(typeof device.lastSeenAt==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(device.lastSeenAt)&&Number.isFinite(Date.parse(device.lastSeenAt))))&&
   (!device.connected||(!device.revoked&&device.lastSeenAt!==null))));
}

/** An old successful response must not leave the UI claiming a live connection. */
export function connectedMedicalDevices(state:MedicalBrowserState|null,now=Date.now()):MedicalBrowserDevice[] {
 return state?.devices.filter(device=>{
  if(!device.connected||device.revoked||!device.lastSeenAt)return false;
  const age=now-Date.parse(device.lastSeenAt);
  return age>=-5_000&&age<medicalBrowserPresenceMs;
 })??[];
}

export class MedicalBrowserError extends Error {
 constructor(message:string,public readonly status:number|null=null){super(message);}
}
const errorMessages:Record<string,string>={
 PREVIEW_READ_ONLY:'এই প্রিভিউতে Chrome সংযোগ পরিবর্তন করা যাবে না।',
 MASTER_ACCESS_DENIED:'Chrome মেডিকেল চেকের জন্য বর্তমান Master অনুমতি প্রয়োজন।',
 SIGN_IN_REQUIRED:'Master Dashboard-এ আবার লগইন করুন।',
 MEDICAL_DEVICE_NOT_FOUND:'এই Chrome সংযোগটি আর পাওয়া যাচ্ছে না।',
};

export async function medicalBrowserRequest(options:{revokeDeviceId?:string;signal?:AbortSignal}={},fetcher:typeof fetch=fetch):Promise<MedicalBrowserState> {
 if(options.revokeDeviceId!==undefined&&!isUuid(options.revokeDeviceId))throw new MedicalBrowserError('Chrome সংযোগটি শনাক্ত করা যায়নি।');
 const revoke=options.revokeDeviceId!==undefined;
 let response:Response;
 try {
  response=await fetcher('/api/admin/medical-browser',{
   method:revoke?'POST':'GET',credentials:'same-origin',cache:'no-store',
   signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(15_000)]):AbortSignal.timeout(15_000),
   ...(revoke?{headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'revoke',data:{deviceId:options.revokeDeviceId}})}:{}),
  });
 }catch(error){if(options.signal?.aborted)throw error;throw new MedicalBrowserError(revoke?'সংযোগ বিচ্ছিন্ন হয়েছে কি না নিশ্চিত হয়নি। বর্তমান অবস্থা আবার দেখুন।':'Chrome-এর বর্তমান সংযোগ যাচাই করা যায়নি।');}
 let result:unknown;
 try{result=await response.json();}catch{throw new MedicalBrowserError('Chrome সংযোগের ফল যাচাই করা যায়নি।',response.status);}
 if(!response.ok){
  const code=result&&typeof result==='object'&&'error' in result?String(result.error):'';
  throw new MedicalBrowserError(errorMessages[code]||(response.status===401?'Master Dashboard-এ আবার লগইন করুন।':'Chrome সংযোগের বর্তমান অবস্থা পাওয়া যায়নি।'),response.status);
 }
 if(!validMedicalBrowserState(result))throw new MedicalBrowserError('Chrome সংযোগের সঠিক ফল পাওয়া যায়নি।');
 return result;
}
