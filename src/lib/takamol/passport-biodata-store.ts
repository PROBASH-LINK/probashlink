import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {createPassportBiodata,PassportBiodataProviderError,type BiodataCache,type PassportBiodataResult} from './passport-biodata';

type Input=Parameters<typeof createPassportBiodata>[0];
const HASH=/^[a-f0-9]{64}$/;
const MAX=4*1024*1024;
class CacheWinnerChanged extends Error {}
type Claim={id:string;cacheKey:string;expiresAt:number};

function failureOutcome(error:unknown):{outcome:'transient'|'held';seconds:number}{
 if(error instanceof PassportBiodataProviderError&&error.code==='AI_RATE_LIMITED'&&error.retryable===true){
  const delay=error.retryAfterSeconds;
  // A longer provider delay must not be shortened by the SQL cooldown cap.
  if(delay===null)return {outcome:'transient',seconds:300};
  if(Number.isFinite(delay)&&delay>=0&&delay<=3600)return {outcome:'transient',seconds:Math.max(60,Math.ceil(delay))};
 }
 return {outcome:'held',seconds:300};
}

/** Only trusted server contexts may call this, after resolving the original document.
 * Caller must recheck job/capability/source permission after this async operation.
 * Originals are never changed; derivatives have immutable content-addressed paths.
 */
export async function persistedPassportBiodata(service:SupabaseClient,input:Input):Promise<PassportBiodataResult>{
 if(input.company!=='alislah'||!isUuid(input.jobId)||!HASH.test(input.sha256))throw Error('INVALID_BIODATA_BINDING');
 const bucket=service.storage.from('takamol-documents');
 let claim:Claim|null=null,finishAttempted=false,winnerReadOnly=false;
 function owned(cacheKey:string){
  if(!claim||claim.cacheKey!==cacheKey||claim.expiresAt<=Date.now())throw new AccessError(409,'PASSPORT_BIODATA_CLAIM_EXPIRED');
  return claim;
 }
 async function finish(outcome:'success'|'transient'|'held',seconds=300){
  if(!claim||finishAttempted)return;
  finishAttempted=true;
  const done=await service.rpc('app_takamol_account_biodata_finish',{
   p_job:input.jobId,p_cache_key:claim.cacheKey,p_claim:claim.id,p_outcome:outcome,p_retry_seconds:seconds,
  });
  if(done.error)throw new AccessError(503,'PASSPORT_BIODATA_CLAIM_UNAVAILABLE');
  if(done.data!==true)throw new AccessError(409,'PASSPORT_BIODATA_CLAIM_EXPIRED');
 }
 async function cached(cacheKey:string):Promise<PassportBiodataResult|null>{
   if(!HASH.test(cacheKey))throw Error('INVALID_BIODATA_KEY');
   const result=await service.rpc('app_takamol_account_biodata_get',{p_job:input.jobId,p_cache_key:cacheKey});
   if(result.error)throw Error('BIODATA_CACHE_UNAVAILABLE');
   const row=result.data;if(!row)return null;
   const m=row.metadata;
   if(row.jobId!==input.jobId||row.cacheKey!==cacheKey||row.sourceSha256!==input.sha256||!m||m.bucket!=='takamol-documents'||!HASH.test(m.sha256)||m.path!==`alislah/${input.jobId}/biodata/${cacheKey}/${m.sha256}.jpg`||m.mime!=='image/jpeg'||!Number.isSafeInteger(m.size)||m.size<1||m.size>MAX)throw Error('BIODATA_CACHE_INVALID');
   const file=await bucket.download(m.path);
   if(file.error||!file.data||file.data.size!==m.size)throw Error('BIODATA_CACHE_FILE_UNAVAILABLE');
   const bytes=new Uint8Array(await file.data.arrayBuffer());
   if(createHash('sha256').update(bytes).digest('hex')!==m.sha256)throw Error('BIODATA_CACHE_FILE_CHANGED');
   // The crop helper performs full geometry/provider/version/source validation.
   return {bytes,mimeType:'image/jpeg',sha256:m.sha256,sourceSha256:row.sourceSha256,cacheKey,width:m.width,height:m.height,rotation:m.rotation,box:m.box,verification:m.verification};
 }
 const cache:BiodataCache={
  get:async cacheKey=>{
   const hit=await cached(cacheKey);if(hit)return hit;
   // After a concurrent winner was stored, a missing cache is an error. Never
   // turn that second read into another paid model request.
   if(winnerReadOnly||claim)throw new AccessError(409,'PASSPORT_BIODATA_CACHE_UNAVAILABLE');
   const reservation=await service.rpc('app_takamol_account_biodata_claim',{
    p_job:input.jobId,p_cache_key:cacheKey,p_source_sha256:input.sha256,
   });
   if(reservation.error)throw new AccessError(503,'PASSPORT_BIODATA_CLAIM_UNAVAILABLE');
   const value=reservation.data;
   if(value?.state==='busy')throw new AccessError(409,'PASSPORT_BIODATA_BUSY');
   if(value?.state==='cooldown')throw new AccessError(429,'PASSPORT_BIODATA_COOLDOWN');
   if(value?.state==='held')throw new AccessError(409,'PASSPORT_BIODATA_HELD');
   const expiry=Date.parse(value?.expiresAt);
   if(value?.state!=='acquired'||!isUuid(value.claimId)||!Number.isFinite(expiry)||expiry<=Date.now())throw new AccessError(503,'PASSPORT_BIODATA_CLAIM_UNAVAILABLE');
   claim={id:value.claimId,cacheKey,expiresAt:expiry};
   // Another worker may have committed between our initial miss and claim.
   const completed=await cached(cacheKey);
   owned(cacheKey);
   return completed;
  },
  set:async(cacheKey,value)=>{
   owned(cacheKey);
   if(!HASH.test(cacheKey)||value.cacheKey!==cacheKey||value.sourceSha256!==input.sha256||value.bytes.length<1||value.bytes.length>MAX||!HASH.test(value.sha256)||createHash('sha256').update(value.bytes).digest('hex')!==value.sha256)throw Error('BIODATA_CACHE_INVALID');
   const path=`alislah/${input.jobId}/biodata/${cacheKey}/${value.sha256}.jpg`;
   const uploaded=await bucket.upload(path,value.bytes,{contentType:'image/jpeg',upsert:false});
   owned(cacheKey);
   const stored=await bucket.download(path);
   owned(cacheKey);
   if(stored.error||!stored.data||stored.data.size!==value.bytes.length||createHash('sha256').update(new Uint8Array(await stored.data.arrayBuffer())).digest('hex')!==value.sha256)throw Error(uploaded.error?'BIODATA_CACHE_UPLOAD_FAILED':'BIODATA_CACHE_VERIFY_FAILED');
   owned(cacheKey);
   const metadata={bucket:'takamol-documents',path,mime:'image/jpeg',size:value.bytes.length,sha256:value.sha256,width:value.width,height:value.height,rotation:value.rotation,box:value.box,verification:value.verification};
   const saved=await service.rpc('app_takamol_account_biodata_put',{p_job:input.jobId,p_cache_key:cacheKey,p_source_sha256:input.sha256,p_metadata:metadata});
   if(saved.error||saved.data?.jobId!==input.jobId||saved.data.cacheKey!==cacheKey||saved.data.sourceSha256!==input.sha256)throw Error('BIODATA_CACHE_SAVE_FAILED');
   if(JSON.stringify(saved.data.metadata)!==JSON.stringify(metadata)){
    // JSONB key order is unspecified. A different winner needs a cache-only read.
    if(saved.data.metadata?.sha256!==value.sha256||saved.data.metadata?.path!==path)throw new CacheWinnerChanged();
   }
  }
 };
 try{
  const result=await createPassportBiodata(input,{cache});
  await finish('success');
  return result;
 }catch(error){
  if(error instanceof CacheWinnerChanged){
   // The immutable durable winner is already verified. Complete this exact
   // lease before loading it; the second helper call is strictly cache-only.
   await finish('success');
   winnerReadOnly=true;
   return createPassportBiodata(input,{cache});
  }
  if(claim&&!finishAttempted){const outcome=failureOutcome(error);await finish(outcome.outcome,outcome.seconds);}
  throw error;
 }
}
