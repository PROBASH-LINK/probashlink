import 'server-only';
import type {requireMasterOwner} from '@/lib/security/master-owner';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {readBody} from '@/lib/security/http';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';
import {GROUP_IMAGE_MAX_BYTES} from '@/lib/live-chat/group-image-policy';
import {GROUP_IMAGE_BUCKET} from '@/lib/live-chat/group-image-service';
import {dispatchMedicalPoster,posterCompanies,MedicalPosterError} from './dispatch';
import {renderMedicalFitPoster} from './render';

type MasterActor=Awaited<ReturnType<typeof requireMasterOwner>>;
/** Uses the current authenticated owner and normal private image RLS. No service
 * key, cloud lookup, new browser permission or model-selected destination. */
export async function sendPendingMedicalPoster(actor:MasterActor,deviceId:string){
 if(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')return;
 const companies=posterCompanies(process.env);
 if(!companies.length||!isUuid(deviceId))return;
 const config=await authConfiguration();
 if(config.preview||config.url!==ownerPilotOrigin)throw new MedicalPosterError('MEDICAL_POSTER_SETUP_REQUIRED');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new MedicalPosterError('MEDICAL_POSTER_AUTH_REQUIRED');
 const deadline=AbortSignal.timeout(35_000);
 const signal=()=>AbortSignal.any([deadline,AbortSignal.timeout(12_000)]);
 const headers={apikey:config.key,Authorization:`Bearer ${session.access_token}`};
 const storageUrl=(path:string)=>`${config.url}/storage/v1/object/${GROUP_IMAGE_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
 return dispatchMedicalPoster({
  render:renderMedicalFitPoster,
  rpc:async(operation,data)=>{
   const result=await actor.supabase.rpc('app_medical_poster',{p_device:deviceId,p_operation:operation,p_data:data}).abortSignal(signal());
   if(result.error)throw new MedicalPosterError(/^MEDICAL_POSTER_[A-Z_]{3,70}$/.test(result.error.message)?result.error.message:'MEDICAL_POSTER_UNAVAILABLE');
   return result.data;
  },
  upload:async(path,bytes,mime)=>{
   const response=await fetch(storageUrl(path),{method:'POST',headers:{...headers,'Content-Type':mime,'Cache-Control':'max-age=0','x-upsert':'false'},body:new Uint8Array(bytes),cache:'no-store',redirect:'error',signal:signal()});
   return response.ok;
  },
  download:async path=>{
   const url=storageUrl(path).replace('/object/','/object/authenticated/');
   const response=await fetch(url,{headers,cache:'no-store',redirect:'error',signal:signal()});
   if(!response.ok)throw new MedicalPosterError('MEDICAL_POSTER_IMAGE_UNAVAILABLE');
   return readBody(new Request(config.url,{method:'POST',body:response.body,headers:{'content-length':response.headers.get('content-length')||''},duplex:'half'} as RequestInit),GROUP_IMAGE_MAX_BYTES);
  },
 },companies,actor.organizationId);
}

export function logMedicalPosterFailure(error:unknown){
 const code=error instanceof MedicalPosterError&&/^MEDICAL_POSTER_[A-Z_]{3,70}$/.test(error.message)?error.message:'MEDICAL_POSTER_RETRY_REQUIRED';
 console.error('[medical-poster]',code);
}
