import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {sameOrigin,isUuid} from '@/lib/security/policy';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {marketingAccess} from '@/lib/marketing-agent/server';
import {manualQuestion} from '@/lib/marketing-agent/composer';
import {safeText} from '@/lib/marketing-agent/model';
import {trainingTopic,customerTeaching,trainingQuota,trainingQuotaRetry} from '@/lib/marketing-agent/training-model';
import {generateTraining,researchTraining,generateCustomerTeaching,generateAutomaticTrainingAnswer} from '@/lib/marketing-agent/training-server';
export const dynamic='force-dynamic';export const runtime='nodejs';export const maxDuration=180;
export async function GET(request:Request){try{const url=new URL(request.url);if(url.searchParams.get('company')!=='alislah')throw new AccessError(400,'MARKETING_COMPANY_NOT_ENABLED');const page=Number(url.searchParams.get('page')||0),view=url.searchParams.get('view')||'active';if(!['active','trash'].includes(view))throw new AccessError(400,'INVALID_TRAINING_INPUT');if(!Number.isSafeInteger(page)||page<0||page>1000)throw new AccessError(400,'INVALID_TRAINING_INPUT');const c=await marketingAccess(request,'app_marketing_training');const [state,quota,customerQueue,history]=await Promise.all([c.rpc('state',{page}),c.rpc('quota').then(trainingQuota).catch(()=>null),c.rpc('customer_state'),c.rpc('history_state',{page,trash:view==='trash'})]);return Response.json({...state,...history,quota,customerQueue},{headers:privateHeaders});}catch(e){return accessFailure(e);}}
// Only a rejected initial claim is safe to retry automatically. Provider errors
// or an uncertain submission never enter this quota-retry path.
async function claimWithQuota(c:Awaited<ReturnType<typeof marketingAccess>>,operation:'claim'|'auto_claim'|'auto_next'|'customer_next'|'customer_activate'|'edit_prepare',data:Record<string,unknown>,requestId:string,research=false){
 try{return await c.rpc(operation,data,requestId);}
 catch(e){
  if(!(e instanceof AccessError)||e.code!=='TRAINING_RATE_LIMITED')throw e;
  const quota=await c.rpc('quota').then(trainingQuota).catch(()=>null),retry=trainingQuotaRetry(quota,operation==='auto_claim'?'auto':['auto_next','customer_next','customer_activate'].includes(operation)?'question':research);
  return Response.json({success:false,error:e.code,quota,...(retry?{...retry,retryReason:operation==='auto_claim'&&quota&&quota.autoRemaining>0?'pace':'hourly'}:{})},{status:429,headers:{...privateHeaders,...(retry?{'Retry-After':String(retry.retryAfterSeconds)}:{})}});
 }
}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');const b=await readJson(request,16000);
  if(b.company!=='alislah'||Object.keys(b).some(k=>!['company','operation','requestId','data'].includes(k))||typeof b.requestId!=='string'||!isUuid(b.requestId)||!b.data||typeof b.data!=='object'||Array.isArray(b.data))throw new AccessError(400,'INVALID_TRAINING_INPUT');
  const d=b.data as Record<string,unknown>,c=await marketingAccess(request,'app_marketing_training');
  if(b.operation==='editHistory'){
   if(Object.keys(d).some(k=>!['entryId','question','answer','communicationRule'].includes(k))||typeof d.entryId!=='string'||!isUuid(d.entryId))throw new AccessError(400,'INVALID_TRAINING_INPUT');
   let communicationRule='';try{communicationRule=customerTeaching({question:'কথার ধরন',answer:'সংরক্ষিত নিয়ম',communicationRule:d.communicationRule??''}).communicationRule;}catch{throw new AccessError(400,'INVALID_TRAINING_INPUT');}
   const question=safeText(d.question,700),answer=safeText(d.answer,2000),claim=await claimWithQuota(c,'edit_prepare',{entryId:d.entryId,question,answer},b.requestId);
   if(claim instanceof Response)return claim;
   if(!claim.claimed)return Response.json({entry:claim.entry},{headers:privateHeaders});
   try{const teaching=await generateCustomerTeaching({ownerAnswer:claim.entry.owner_answer,previousQuestion:claim.entry.question});if(teaching&&!teaching.communicationRule)teaching.communicationRule=communicationRule;return Response.json(await c.rpc('edit_complete',{customerTeaching:teaching},b.requestId),{headers:privateHeaders});}
   catch(e){await c.rpc('fail',{error:e instanceof AccessError?e.code:'TRAINING_PUBLICATION_FAILED'},b.requestId).catch(()=>undefined);throw e;}
  }
  if(b.operation==='deleteHistory'||b.operation==='restoreHistory'){
   if(Object.keys(d).some(k=>k!=='entryId')||typeof d.entryId!=='string'||!isUuid(d.entryId))throw new AccessError(400,'INVALID_TRAINING_INPUT');
   return Response.json(await c.rpc(b.operation==='deleteHistory'?'history_delete':'history_restore',{entryId:d.entryId},b.requestId),{headers:privateHeaders});
  }
  if(b.operation==='autoCustomerQuestion'||b.operation==='activateCustomerQuestion'){
   const expected=d.expectedQuestionId;
   if(!Object.hasOwn(d,'expectedQuestionId')||(expected!==null&&(typeof expected!=='string'||!isUuid(expected))))throw new AccessError(400,'INVALID_TRAINING_INPUT');
   let selected;
   if(b.operation==='autoCustomerQuestion'){
    if(Object.keys(d).some(k=>!['topic','expectedQuestionId'].includes(k)))throw new AccessError(400,'INVALID_TRAINING_INPUT');
    selected=await claimWithQuota(c,'customer_next',{topic:trainingTopic(d.topic),expectedQuestionId:expected},b.requestId);
   }else{
    if(Object.keys(d).some(k=>!['queueId','expectedQuestionId'].includes(k))||typeof d.queueId!=='string'||!isUuid(d.queueId))throw new AccessError(400,'INVALID_TRAINING_INPUT');
    selected=await claimWithQuota(c,'customer_activate',{queueId:d.queueId,expectedQuestionId:expected},b.requestId);
   }
   if(selected instanceof Response)return selected;
   if(selected.exhausted)throw new AccessError(409,'TRAINING_CUSTOMER_QUESTIONS_COMPLETE');
   return Response.json(selected,{headers:privateHeaders});
  }
  if(b.operation==='autoQuestion'){
   if(Object.keys(d).some(k=>!['topic','expectedQuestionId'].includes(k))||typeof d.expectedQuestionId!=='string'||!isUuid(d.expectedQuestionId))throw new AccessError(400,'INVALID_TRAINING_INPUT');
   const topic=trainingTopic(d.topic),selected=await claimWithQuota(c,'auto_next',{topic,expectedQuestionId:d.expectedQuestionId},b.requestId);
   return selected instanceof Response?selected:Response.json(selected,{headers:privateHeaders});
  }
  if(['autoAnswer','autoSubmit','autoCancel'].includes(String(b.operation))){
   if(b.operation==='autoAnswer'){
    if(Object.keys(d).some(k=>!['topic','expectedQuestionId'].includes(k))||typeof d.expectedQuestionId!=='string'||!isUuid(d.expectedQuestionId))throw new AccessError(400,'INVALID_TRAINING_INPUT');
    const topic=trainingTopic(d.topic);let claim;
    try{claim=await claimWithQuota(c,'auto_claim',{topic,expectedQuestionId:d.expectedQuestionId},b.requestId);}
    catch(e){if(e instanceof AccessError&&e.code==='TRAINING_AUTO_NEEDS_OWNER')await c.rpc('customer_defer',{expectedQuestionId:d.expectedQuestionId}).catch(()=>undefined);throw e;}
    if(claim instanceof Response)return claim;
    if(!claim.claimed)return Response.json({entry:claim.entry},{headers:privateHeaders});
    try{
     const draft=await generateAutomaticTrainingAnswer({question:claim.previousQuestion,sources:claim.groundingSources});
     return Response.json(await c.rpc('auto_answer',draft,b.requestId),{headers:privateHeaders});
    }catch(e){await c.rpc('fail',{error:e instanceof AccessError?e.code:'TRAINING_AUTO_FAILED'},b.requestId).catch(()=>undefined);throw e;}
   }
   if(Object.keys(d).length)throw new AccessError(400,'INVALID_TRAINING_INPUT');
   if(b.operation==='autoCancel')return Response.json(await c.rpc('auto_cancel',{},b.requestId),{headers:privateHeaders});
   const prepared=await c.rpc('auto_submit_prepare',{},b.requestId);
   if(!prepared.claimed)return Response.json({entry:prepared.entry},{headers:privateHeaders});
   try{
    const entry=prepared.entry;
    const output=entry.question_origin==='customer_message'?{reply:'গ্রাহকের প্রশ্নের উত্তর আপনার শেখানো তথ্য দিয়ে যাচাই হয়েছে।',question:entry.question,learned:[],factsToReview:[],lesson:null,customerTeaching:null,sources:[],researchSummary:'',researchedAt:null}:await generateTraining({topic:trainingTopic(entry.topic),kind:'answer',ownerAnswer:entry.generated_answer,previousQuestion:entry.question,history:prepared.history,profile:{},approvedFacts:prepared.groundingSources,research:null,answerSource:'ai_assisted'});
    // The coach supplies the follow-up, never rewrites an already validated AI
    // answer into new public facts. Original owner attribution stays separate.
    output.customerTeaching=customerTeaching({question:entry.generated_question,answer:entry.generated_answer,communicationRule:''});
    output.lesson=null;
    return Response.json(await c.rpc('complete',{output},b.requestId),{headers:privateHeaders});
   }catch(e){await c.rpc('fail',{error:e instanceof AccessError?e.code:'TRAINING_AUTO_FAILED'},b.requestId).catch(()=>undefined);throw e;}
  }
  if(b.operation==='publishExisting'||b.operation==='retire'){
   if(Object.keys(d).some(k=>k!=='entryId')||typeof d.entryId!=='string'||!isUuid(d.entryId))throw new AccessError(400,'INVALID_TRAINING_INPUT');
   if(b.operation==='retire')return Response.json(await c.rpc('retire',{entryId:d.entryId},b.requestId),{headers:privateHeaders});
   const prepared=await c.rpc('prepare_publish',{entryId:d.entryId},b.requestId);
   if(!prepared.claimed)return Response.json({entry:prepared.entry},{headers:privateHeaders});
   try{
    const teaching=await generateCustomerTeaching({ownerAnswer:prepared.entry.owner_answer,previousQuestion:prepared.entry.question});
    return Response.json(await c.rpc('publish_existing',{entryId:d.entryId,customerTeaching:teaching},b.requestId),{headers:privateHeaders});
   }catch(e){await c.rpc('publication_fail',{entryId:d.entryId},b.requestId).catch(()=>undefined);throw e;}
  }
  if(b.operation!=='interview'||Object.keys(d).some(k=>!['topic','kind','answer','expectedQuestionId','question'].includes(k))||!['start','answer','research'].includes(String(d.kind)))throw new AccessError(400,'INVALID_TRAINING_INPUT');
  const topic=trainingTopic(d.topic),kind=d.kind as 'start'|'answer'|'research',answer=safeText(d.answer,2000,kind==='answer'),question=manualQuestion(d.question,kind);
  if(kind==='answer'?(typeof d.expectedQuestionId!=='string'||!isUuid(d.expectedQuestionId)):(Boolean(answer)||Object.hasOwn(d,'expectedQuestionId')))throw new AccessError(400,'INVALID_TRAINING_INPUT');
  const claim=await claimWithQuota(c,'claim',{topic,kind,answer,...(kind==='answer'?{expectedQuestionId:d.expectedQuestionId}:{})},b.requestId,kind==='research');if(claim instanceof Response)return claim;if(!claim.claimed)return Response.json({entry:claim.entry},{headers:privateHeaders});
  try{
   const research=kind==='research'?await researchTraining(topic):claim.research;
   const output=question?{reply:'আপনার প্রশ্নটি উত্তর দেওয়ার জন্য প্রস্তুত।',question,learned:[],factsToReview:[],lesson:null,customerTeaching:null,sources:[],researchSummary:'',researchedAt:null}:await generateTraining({topic,kind,ownerAnswer:answer,previousQuestion:claim.previousQuestion,history:claim.history,profile:claim.profile,approvedFacts:claim.approvedFacts,research});
   if(kind==='answer'){const source=(await c.rpc('state')).latest?.find((entry:{id:string;question_origin?:string})=>entry.id===d.expectedQuestionId);if(source?.question_origin==='customer_message')output.question=claim.previousQuestion;}
   return Response.json(await c.rpc('complete',{output},b.requestId),{headers:privateHeaders});
  }catch(e){await c.rpc('fail',{error:e instanceof AccessError?e.code:'TRAINING_FAILED'},b.requestId).catch(()=>undefined);throw e;}
 }catch(e){if(e instanceof Error&&['INVALID_TRAINING_INPUT','INVALID_TRAINING_LESSON','INVALID_MARKETING_INPUT'].includes(e.message))return accessFailure(new AccessError(400,e.message));return accessFailure(e);}
}
