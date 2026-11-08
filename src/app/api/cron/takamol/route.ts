import {centralCronAuthorized} from '@/lib/central-services/delivery';
import {passportReaderService} from '@/lib/passport-reader/server';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {privateHeaders} from '@/lib/security/http';
import {processTakamolNotice} from '@/lib/takamol/notice-worker';
import {takamolNoticeDiagnostic} from '@/lib/takamol/notice-diagnostics';
import {processVisaNoticeBatch} from '@/lib/okala-visa/notice-worker';
import {processManualFingerNoticeBatch} from '@/lib/mofa-manual-notices/notice-worker';
import type {TakamolDeliveryPorts} from '@/lib/takamol/delivery';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
export async function GET(request:Request){
 const invocationStarted=Date.now();
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
 if(process.env.TAKAMOL_NOTIFICATIONS_ENABLED!=='true'||process.env.VERCEL_ENV!=='production'||previewRuntime(process.env))return Response.json({state:'disabled'},{headers:privateHeaders});
 try{
  const service=passportReaderService();
  const sender:TakamolDeliveryPorts['sender']=async()=>{const r=await service.rpc('app_takamol_sender');return r.error?null:r.data;};
  if(!await sender())return Response.json({state:'setup_required'},{headers:privateHeaders});
  const batch=await service.rpc('app_takamol_notice_batch');if(batch.error||!Array.isArray(batch.data))throw Error('QUEUE_UNAVAILABLE');
  const results=[];const start=Date.now();
  for(const id of batch.data){
   if(Date.now()-start>180000)break;
   try{
    const result=await processTakamolNotice(service,id,{sender,scheduleCallingReady:process.env.TAKAMOL_SCHEDULE_CALLING_VERIFIED==='true'});
    const diagnostic=takamolNoticeDiagnostic(id,result);if(diagnostic)console.warn(JSON.stringify(diagnostic));
    results.push(result);
   }catch(error){console.warn(JSON.stringify(takamolNoticeDiagnostic(id,undefined,error)));results.push({state:'deferred'});}
  }
  // Both later workflows own their ledger; neither invents a Takamol job.
  let visaResults:Awaited<ReturnType<typeof processVisaNoticeBatch>>=[];
  let manualFingerResults:Awaited<ReturnType<typeof processManualFingerNoticeBatch>>=[];
  const manualEnabled=process.env.MOFA_MANUAL_START_ENABLED==='true';
  const visa=async()=>{if(process.env.OKALA_VISA_ENABLED==='true'){
   try{visaResults=await processVisaNoticeBatch(service,{sender},Math.min(start+240000,invocationStarted+285000));}catch{visaResults=[{state:'deferred'}];}
  }};
  const manualFinger=async()=>{if(manualEnabled&&Date.now()+95000<invocationStarted+285000){
   try{manualFingerResults=await processManualFingerNoticeBatch(service,{sender},invocationStarted+285000);}catch{manualFingerResults=[{state:'deferred'}];}
  }};
  // Rotate the two independent queues only when the new feature is enabled.
  // Each worker rechecks its deadline before claiming any irreversible send.
  if(manualEnabled&&Math.floor(invocationStarted/60000)%2===0){await manualFinger();await visa();}
  else{await visa();await manualFinger();}
  return Response.json({results,visaResults,manualFingerResults},{headers:privateHeaders});
 }catch{return Response.json({error:'TAKAMOL_QUEUE_UNAVAILABLE'},{status:503,headers:privateHeaders});}
}
