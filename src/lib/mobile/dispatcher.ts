import 'server-only';
import {isCallPush} from './call-push';
import {mobileAdmin} from './server';
import {apnsCredential,fcmBearer,sendAPNs,sendFCM,type PushJob} from './push';
export async function dispatchMobilePush(){
 const android=process.env.MOBILE_FCM_ENABLED==='true',ios=process.env.MOBILE_APNS_ENABLED==='true';
 if(!android&&!ios)return {enabled:false};
 // Credentials are resolved before claiming. Auth outages leave notification jobs queued.
 const fcm=android?await fcmBearer():null,apns=ios?apnsCredential():null,admin=mobileAdmin();
 let accepted=0,failed=0,review=0,retrying=0,hadErrors=false;
 const deadline=Date.now()+20000,seen=new Set<number>();let batches=0;
 type CollectionState='completed'|'unavailable'|'deferred';
 async function collect(name:'app_mobile_call_push_collect'|'app_mobile_push_collect'):Promise<CollectionState>{
  try{
   const {data,error}=await admin.rpc(name);
   if(error||!Number.isSafeInteger(data)||data<0)throw Error('PUSH_COLLECTION_UNAVAILABLE');
   return 'completed';
  }catch{
   // A collection timeout must not prevent already-queued jobs from being sent.
   // Log only a fixed code: database errors may contain private infrastructure details.
   console.warn(name==='app_mobile_call_push_collect'?'MOBILE_PUSH_CALL_COLLECTION_UNAVAILABLE':'MOBILE_PUSH_COLLECTION_UNAVAILABLE');
   return 'unavailable';
  }
 }
 async function drainReady(){
 for(;batches<25&&Date.now()<deadline;){
 batches++;
 const {data,error}=await admin.rpc('app_mobile_push_claim',{p_platforms:[...(android?['android']:[]),...(ios?['ios']:[])]});
 if(error||!Array.isArray(data))throw Error('PUSH_CLAIM_UNAVAILABLE');
 if(data.length===0)break;
 // A claimed job must never be sent twice, including an unexpected repeated RPC response.
 for(const job of data as PushJob[]){
  if(!Number.isSafeInteger(job.id)||job.id<1)throw Error('PUSH_INVALID_CLAIM');
  if(seen.has(job.id))throw Error('PUSH_DUPLICATE_CLAIM');
  seen.add(job.id);
 }
 const urgent=(data as PushJob[]).some(isCallPush),parallel=urgent?10:4;
 // Urgent call bursts drain within a bounded request; every job still authorizes immediately before send.
 for(let start=0;start<data.length;start+=parallel){
  const results=await Promise.allSettled((data as PushJob[]).slice(start,start+parallel).map(async job=>{
   let allowed:unknown;
   try{
    const check=await admin.rpc('app_mobile_push_authorize',{p_id:job.id});
    if(check.error)throw Error('PUSH_ACCESS_UNAVAILABLE');allowed=check.data;
   }catch{
    // No provider request occurred: retrying this authorization failure is safe.
    // If recording fails too, only this job remains claimed for later review.
    hadErrors=true;
    try{
     const {error}=await admin.rpc('app_mobile_push_finish',{p_id:job.id,p_state:'retry',p_provider_id:'retry-after:60'});
     if(!error)retrying++;
    }catch{}
    return;
   }
   if(allowed!==true)return;
   const result=job.platform==='android'&&fcm?await sendFCM(job,fcm):job.platform==='ios'&&apns?await sendAPNs(job,apns):{state:'failed' as const};
   const {error:finishError}=await admin.rpc('app_mobile_push_finish_diagnostics',{p_id:job.id,p_state:result.state,p_provider_id:result.state==='retry'?`retry-after:${result.retryAfterSeconds??60}`:result.providerId||null,p_http_status:result.httpStatus??null,p_error_code:result.errorCode??null});
   if(finishError)throw Error('PUSH_RESULT_UNAVAILABLE');
   if(result.state==='sent')accepted++;else if(result.state==='review')review++;else if(result.state==='retry')retrying++;else failed++;
  }));
  if(results.some(result=>result.status==='rejected'))hadErrors=true;
 }
 if(!urgent||Date.now()>=deadline)break;
 }
 }
 // Calls have a short expiry. Collect them separately and send ready work before
 // ordinary intake; failure of either collector cannot discard the other queue.
 const calls=await collect('app_mobile_call_push_collect');
 await drainReady();
 let normal:CollectionState='deferred';
 if(batches<25&&Date.now()<deadline){
  normal=await collect('app_mobile_push_collect');
  await drainReady();
 }
 // All jobs were claimed together. An independent failure must not strand later batches.
 if(hadErrors)throw Error('PUSH_BATCH_UNAVAILABLE');
 return {providerAccepted:accepted,failed,review,retrying,collection:{calls,normal},degraded:calls==='unavailable'||normal==='unavailable'};
}
