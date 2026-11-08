export type TrainingLoopLimit=1|3|5|10|'continuous';
export type TrainingLoopPhase='idle'|'generating'|'choosing'|'submitting'|'waiting'|'stopping'|'paused'|'complete'|'error';
export type TrainingLoopSnapshot={phase:TrainingLoopPhase;completed:number;selected:number;deferred:number;startedAt:number|null;endsAt:number|null;endReason:'knowledge_exhausted'|'customer_questions_exhausted'|'recovery_limit'|'duration_complete'|'round_limit'|null;limit:TrainingLoopLimit;question:string;answer:string;nextAt:number|null;retryAt:number|null;waitReason:'interval'|'rate_limit'|'pace'|'session_end'|null;finishingSubmission:boolean;error:string};
export type TrainingLoopEntry={id:string;state:string;kind?:string;owner_answer?:string;question_origin?:string;answer_source?:string;generated_answer?:string|null;auto_stage?:string|null;answer_model?:string|null;answer_reasoning?:string|null;publication_state?:string;output?:{question:string}|null};
export type TrainingLoopOptions<T extends TrainingLoopEntry>={
 limit:TrainingLoopLimit;question:{id:string;text:string}|null;questionSource?:'customer_messages';nextId:()=>string;canContinue:()=>boolean;
 generate:(requestId:string,expectedQuestionId:string)=>Promise<T>;submit:(requestId:string)=>Promise<T>;cancel:(requestId:string)=>Promise<void>;
 nextQuestion?:(requestId:string,expectedQuestionId:string|null)=>Promise<T>;
 onChange:(snapshot:TrainingLoopSnapshot)=>void;onSubmitted:(entry:T)=>Promise<void>;
 now?:()=>number;wait?:(milliseconds:number,wake:AbortSignal)=>Promise<void>;
};
export const TRAINING_CONTINUOUS_INTERVAL_MS=30*1000;
export const TRAINING_CONTINUOUS_DURATION_MS=60*60*1000;
export const TRAINING_CONTINUOUS_MAX_ROUNDS=120;
const messages={draft:'GPT-এর সম্পূর্ণ উত্তর পাওয়া যায়নি। নতুন করে শুরু করার আগে ইতিহাস দেখুন।',question:'শেখানো তথ্য থেকে পরের প্রশ্নটি নিশ্চিত হয়নি। Refresh করে ইতিহাস দেখুন।',submit:'চলতি আলাপের ফল নিশ্চিত হয়নি। আবার চালু করার আগে Refresh করে ইতিহাস দেখুন।',publication:'আলাপ সংরক্ষিত হয়েছে, তবে গ্রাহকের শেখা চালু হয়নি। চক্র থামানো হয়েছে; ইতিহাসে কারণ দেখুন।'};
function errorCode(error:unknown){return error&&typeof error==='object'&&'code' in error?error.code:null;}
function waitFor(milliseconds:number,signal:AbortSignal){return new Promise<void>(resolve=>{if(signal.aborted){resolve();return;}const finish=()=>{clearTimeout(timer);signal.removeEventListener('abort',finish);resolve();};const timer=setTimeout(finish,milliseconds);signal.addEventListener('abort',finish,{once:true});});}
function quotaTiming(error:unknown,now:number){
 if(!error||typeof error!=='object')return null;
 const value=error as {code?:unknown;retryAt?:unknown;retryAfterSeconds?:unknown;retryReason?:unknown};
 if(value.code!=='TRAINING_RATE_LIMITED')return null;
 const serverAt=typeof value.retryAt==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value.retryAt)?Date.parse(value.retryAt):NaN;
 const reason=value.retryReason==='pace'?'pace' as const:'rate_limit' as const;
 // Schedule from the relative delay, but display the server's actual timestamp.
 // Keeping both clocks separate prevents device skew from changing either one.
 if(typeof value.retryAfterSeconds==='number'&&Number.isFinite(value.retryAfterSeconds)&&value.retryAfterSeconds>0&&value.retryAfterSeconds<=3600){
  const nextAt=now+Math.max(1000,value.retryAfterSeconds*1000);
  return {nextAt,retryAt:Number.isFinite(serverAt)?serverAt:nextAt,reason};
 }
 const delay=serverAt-now;
 return Number.isFinite(serverAt)&&delay>0&&delay<=3600000?{nextAt:now+Math.max(1000,delay),retryAt:serverAt,reason}:null;
}
/** A browser-session loop. Each round uses one ID for generate, submit and cancel. */
export function createTrainingLoop<T extends TrainingLoopEntry>(options:TrainingLoopOptions<T>){
 const now=options.now??Date.now,wait=options.wait??waitFor,wake=new AbortController();
 const customerQuestions=options.questionSource==='customer_messages';
 let stopped=false,started=false,requestId:string|null=null,stage:'generate'|'question'|'submit'|null=null,lastGenerateAt:number|null=null;
 let snapshot:TrainingLoopSnapshot={phase:'idle',completed:0,selected:0,deferred:0,startedAt:null,endsAt:null,endReason:null,limit:options.limit,question:customerQuestions?'':options.question?.text??'',answer:'',nextAt:null,retryAt:null,waitReason:null,finishingSubmission:false,error:''};
 const update=(patch:Partial<TrainingLoopSnapshot>)=>{snapshot={...snapshot,...patch};options.onChange(snapshot);};
 const cancel=async(id:string)=>{try{await options.cancel(id);}catch{/* Unsubmitted drafts never auto-submit; the next read shows any remaining state. */}};
 const pause=()=>{stopped=true;wake.abort();if(stage==='generate'&&requestId)void cancel(requestId);update({phase:stage?'stopping':'paused',finishingSubmission:stage==='submit',nextAt:null,retryAt:null,waitReason:null});};
 const durationExpired=()=>snapshot.endsAt!==null&&now()>=snapshot.endsAt;
 const allowed=()=>{
  if(stopped||!options.canContinue())return false;
  if(durationExpired()){if(!snapshot.endReason)update({endReason:'duration_complete'});return false;}
  if(options.limit==='continuous'&&snapshot.completed>=TRAINING_CONTINUOUS_MAX_ROUNDS){if(!snapshot.endReason)update({endReason:'round_limit'});return false;}
  return true;
 };
 async function waitUntil(nextAt:number,reason:'interval'|'rate_limit'|'pace',retryAt:number|null=null){
  const sessionEnd=snapshot.endsAt!==null&&nextAt>=snapshot.endsAt;
  const deadline=sessionEnd?snapshot.endsAt!:nextAt;
  stage=null;update({phase:'waiting',nextAt:deadline,retryAt:sessionEnd?null:retryAt,waitReason:sessionEnd?'session_end':reason});
  await wait(Math.max(0,deadline-now()),wake.signal);
 }
 async function chooseQuestion(expectedQuestionId:string|null){
  const choose=options.nextQuestion;
  if(!choose){if(customerQuestions)throw Error(messages.question);return null;}
  if(customerQuestions&&snapshot.selected>=TRAINING_CONTINUOUS_MAX_ROUNDS){update({endReason:'round_limit'});return null;}
  const id=options.nextId();requestId=id;
  while(allowed()){
   stage='question';update({phase:'choosing',answer:'',nextAt:null,retryAt:null,waitReason:null,finishingSubmission:false});
   if(!allowed()){stage=null;requestId=null;return null;}
   try{
    const entry=await choose(id,expectedQuestionId);
    if(entry.id!==id||entry.state!=='complete'||entry.kind!=='start'||entry.owner_answer!==''||!entry.output?.question?.trim()||(customerQuestions&&entry.question_origin!=='customer_message'))throw Error(messages.question);
    if(customerQuestions)update({selected:snapshot.selected+1,question:entry.output.question});
    stage=null;requestId=null;return entry;
   }catch(e){
    if(!allowed())throw e;
    if(customerQuestions&&errorCode(e)==='TRAINING_CUSTOMER_QUESTIONS_COMPLETE'){stage=null;requestId=null;update({endReason:'customer_questions_exhausted'});return null;}
    if(!customerQuestions&&errorCode(e)==='TRAINING_AUTO_PRACTICE_COMPLETE'){stage=null;requestId=null;update({endReason:'knowledge_exhausted'});return null;}
    const timing=quotaTiming(e,now());
    if(timing===null)throw e;
    await waitUntil(timing.nextAt,timing.reason,timing.retryAt);
   }
  }
  stage=null;requestId=null;return null;
 }
 async function run(){
  if(started)return snapshot;started=true;
  const startedAt=now();update({startedAt,endsAt:options.limit==='continuous'||customerQuestions?startedAt+TRAINING_CONTINUOUS_DURATION_MS:null});
  let question=options.question,consecutiveMissing=0,needsSelection=customerQuestions;
  try{
   while(allowed()&&(options.limit==='continuous'||snapshot.completed<options.limit)){
    if(needsSelection){
     const next=await chooseQuestion(question?.id??null);
     if(!next||!allowed())break;
     question={id:next.id,text:next.output!.question};needsSelection=false;
    }
    if(!question)throw Error(messages.question);
    let began=now(),draft:T|null=null;requestId=options.nextId();
    while(allowed()){
     // Pace starts, not completions. Slow requests remain serial and do not
     // acquire an additional thirty-second delay after they finish.
     if((options.limit==='continuous'||customerQuestions)&&lastGenerateAt!==null&&now()<lastGenerateAt+TRAINING_CONTINUOUS_INTERVAL_MS)await waitUntil(lastGenerateAt+TRAINING_CONTINUOUS_INTERVAL_MS,'interval');
     if(!allowed())break;
     const previousGenerateAt=lastGenerateAt;
     began=now();lastGenerateAt=began;stage='generate';update({phase:'generating',question:question.text,answer:'',nextAt:null,retryAt:null,waitReason:null,finishingSubmission:false});
     if(!allowed()){stage=null;break;}
     try{draft=await options.generate(requestId,question.id);break;}
     catch(e){
      if(allowed()&&options.nextQuestion&&(errorCode(e)==='TRAINING_AUTO_NEEDS_OWNER'||(customerQuestions&&['TRAINING_AUTO_UNGROUNDED','CUSTOMER_TEACHING_UNSUPPORTED_NUMBER'].includes(String(errorCode(e)))))){
       // Missing answers stay deferred. Customer sessions continue through the
       // server queue, while older coach sessions retain their recovery bound.
       stage=null;requestId=null;consecutiveMissing++;update({deferred:snapshot.deferred+1});
       if(!customerQuestions&&consecutiveMissing>=3){update({endReason:'recovery_limit'});break;}
       const next=await chooseQuestion(question.id);
       if(!next||!allowed())break;
       question={id:next.id,text:next.output!.question};requestId=options.nextId();continue;
      }
      const timing=quotaTiming(e,now());
      if(!allowed()||timing===null)throw e;
      // A quota rejection happens before claiming a row. Keep the request ID
      // and prior accepted start: rejected calls do not reset the cadence.
      // Do not cancel a nonexistent draft while waiting.
      lastGenerateAt=previousGenerateAt;
      await waitUntil(timing.nextAt,timing.reason,timing.retryAt);
     }
    }
    if(!draft){stage=null;requestId=null;break;}
    if(draft.id!==requestId||draft.answer_source!=='ai_assisted'||draft.auto_stage!=='ready'||draft.answer_model!=='gpt-6.1-sol'||draft.answer_reasoning!=='medium'||!draft.generated_answer?.trim())throw Error(messages.draft);
    update({answer:draft.generated_answer});
    if(!allowed()){await cancel(requestId);stage=null;break;}
    stage='submit';update({phase:'submitting'});
    if(!allowed()){await cancel(requestId);stage=null;break;}
    const entry=await options.submit(requestId);
    if(entry.id!==requestId||entry.state!=='complete'||entry.auto_stage!=='complete'||!entry.output?.question?.trim())throw Error(messages.submit);
    stage=null;requestId=null;consecutiveMissing=0;
    if(entry.publication_state==='published')update({completed:snapshot.completed+1});
    await options.onSubmitted(entry);
    if(entry.publication_state!=='published'&&!(customerQuestions&&entry.publication_state==='blocked'))throw Error(messages.publication);
    if(customerQuestions&&entry.publication_state==='blocked')update({deferred:snapshot.deferred+1});
    question={id:entry.id,text:entry.output.question};
    needsSelection=customerQuestions;
    if(!allowed()||(options.limit!=='continuous'&&snapshot.completed>=options.limit))break;
    if(options.limit==='continuous'||customerQuestions){
     const nextAt=Math.max(now(),began+TRAINING_CONTINUOUS_INTERVAL_MS);
     if(nextAt>now())await waitUntil(nextAt,'interval');
    }
   }
   update({phase:stopped||!options.canContinue()?'paused':'complete',nextAt:null,retryAt:null,waitReason:null,finishingSubmission:false});
  }catch(e){
   const expiredOperation=durationExpired()&&(stage==='generate'||stage==='question');
   if(requestId&&stage==='generate')await cancel(requestId);
   stage=null;requestId=null;
   const paused=stopped||!options.canContinue(),timedOut=expiredOperation&&!paused;
   update({phase:paused?'paused':timedOut?'complete':'error',...(timedOut?{endReason:'duration_complete' as const}:{}),nextAt:null,retryAt:null,waitReason:null,finishingSubmission:false,error:paused||timedOut?'':e instanceof Error?e.message:'স্বয়ংক্রিয় আলাপ থেমেছে। ইতিহাস দেখে আবার শুরু করুন।'});
  }
  return snapshot;
 }
 return {run,pause};
}
