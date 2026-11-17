import 'server-only';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';
import {medicalPassport,validMedicalEnqueue,validMedicalState} from './validation';
import type {MedicalCheckState,MedicalEnqueueResult} from './types';

function failure(error:{code?:string;message?:string}|null):never {
 const status=error?.code==='42501'?403:error?.code==='22023'?400:error?.code==='PT409'||error?.code==='23505'?409:503;
 const code=/^MEDICAL_[A-Z_]{3,80}$/.test(error?.message??'')?error!.message!:'MEDICAL_UNAVAILABLE';
 throw new AccessError(status,code);
}
export async function medicalCheckAccess(company:CompanyId,request:Request) {
 if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 const actor=await requireMasterOwner(request);
 async function call(operation:'state'|'enqueue'|'configure',requestId:string|null=null,data:Record<string,unknown>={}) {
  if(operation!=='state'&&(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview'))throw new AccessError(403,'PREVIEW_READ_ONLY');
  if(operation!=='state'&&!isUuid(requestId))throw new AccessError(400,'MEDICAL_INVALID_INPUT');
  const result=await actor.supabase.rpc('app_medical_check',{p_company:company,p_operation:operation,p_request:requestId,p_data:data});
  if(result.error)failure(result.error);
  return result.data as unknown;
 }
 return {
  async state():Promise<MedicalCheckState>{const value=await call('state');if(!validMedicalState(value,company))throw new AccessError(503,'MEDICAL_RESPONSE_NOT_VERIFIED');return value;},
  async configure(enabled:boolean,requestId:string):Promise<MedicalCheckState>{
   if(typeof enabled!=='boolean')throw new AccessError(400,'MEDICAL_INVALID_INPUT');
   const value=await call('configure',requestId,{enabled});if(!validMedicalState(value,company))throw new AccessError(503,'MEDICAL_RESPONSE_NOT_VERIFIED');return value;
  },
  async enqueue(passportNumber:string|undefined,requestId:string):Promise<MedicalEnqueueResult>{
   let passport:string|undefined;try{passport=passportNumber===undefined?undefined:medicalPassport(passportNumber);}catch{throw new AccessError(400,'MEDICAL_INVALID_PASSPORT');}
   const value=await call('enqueue',requestId,passport?{passportNumber:passport}:{});
   if(!validMedicalEnqueue(value,company,requestId))throw new AccessError(503,'MEDICAL_RESPONSE_NOT_VERIFIED');return value;
  },
 };
}
/** The model port can inspect and enqueue only. It cannot configure automation,
 * submit observations, choose database fields, or declare a medical result. */
export async function createMedicalCheckPort(company:CompanyId,request:Request) {
 const access=await medicalCheckAccess(company,request);
 return {state:access.state,enqueue:(passportNumber?:string)=>access.enqueue(passportNumber,randomUUID())};
}

export function medicalWorkerStore() {
 if(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(403,'PREVIEW_READ_ONLY');
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(url!==ownerPilotOrigin||!key)throw new AccessError(503,'MEDICAL_WORKER_SETUP_REQUIRED');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25_000)})}});
}
