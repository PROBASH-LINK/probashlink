import {safeText} from './model';
export const trainingTopics={preparation:'সৌদিতে কাজের প্রস্তুতি',documents:'কাগজপত্র ও যাচাই',contracts:'চাকরির শর্ত ও চুক্তি',fees:'খরচ সম্পর্কে প্রশ্ন',objections:'গ্রাহকের আপত্তি ও দুশ্চিন্তা',followup:'পরবর্তী পদক্ষেপ ও ফলোআপ'} as const;
export type TrainingTopic=keyof typeof trainingTopics;
export type TrainingSource={title:string;url:string};
export type TrainingLesson={title:string;category:'needs'|'fee_scope'|'objection'|'clarity'|'repetition'|'next_step'|'voice_script';rule:string;customerQuestion:string;preferredAnswer:string};
export type CustomerTeaching={question:string;answer:string;communicationRule:string};
export type TrainingGroundingSource={id:string;question:string;answer:string;communicationRule:string;hash:string};
export type TrainingOutput={reply:string;question:string;learned:string[];factsToReview:string[];lesson:TrainingLesson|null;customerTeaching?:CustomerTeaching|null;sources:TrainingSource[];researchSummary:string;researchedAt:string|null};
export type TrainingCustomerSource={intentKey:string;occurrences:number;channels:('whatsapp'|'messenger'|'website')[];lastSeenAt:string};
export type TrainingCustomerQuestion=TrainingCustomerSource&{id:string;topic:TrainingTopic;question:string;status:'pending'|'selected'|'needs_owner';reason?:string|null};
export type TrainingCustomerQueue={coverageDays:90;scanLimit:5000;scanned:number;hasMore:boolean;lastScannedAt:string|null;total:number;pendingTotal:number;needsOwnerTotal:number;answeredTotal:number;pending:TrainingCustomerQuestion[]};
export type TrainingEntry={id:string;deleted_at?:string|null;revision_of?:string|null;replaced_by?:string|null;topic:TrainingTopic;kind:'start'|'answer'|'research';owner_answer:string;question:string;state:'generating'|'complete'|'failed';output:TrainingOutput|null;draft_id:string|null;created_at:string;error_code:string|null;publication_state:'unpublished'|'published'|'withdrawn'|'blocked';published_at:string|null;publication_error:string|null;answer_source:'owner_direct'|'ai_assisted';generated_answer:string;generated_question:string;auto_stage:'answering'|'ready'|'submitting'|'complete'|'cancelled'|'failed'|null;answer_model:string|null;answer_reasoning:string|null;grounding_sources:TrainingGroundingSource[];question_source_entry?:string|null;deferred_question_id?:string|null;question_origin?:'coach'|'customer_message';customer_question_id?:string|null;customer_source?:TrainingCustomerSource|null};
export type TrainingQuota={limit:12;used:number;remaining:number;serverNow:string;retryAt:string|null;retryAfterSeconds:number;researchLimit:4;researchUsed:number;researchRemaining:number;researchRetryAt:string|null;researchRetryAfterSeconds:number;autoLimit:120;autoUsed:number;autoRemaining:number;autoRetryAt:string|null;autoRetryAfterSeconds:number;autoIntervalSeconds:30;autoQuestionLimit:120;autoQuestionUsed:number;autoQuestionRemaining:number;autoQuestionRetryAt:string|null;autoQuestionRetryAfterSeconds:number};
export type TrainingState={company:'alislah';entries:TrainingEntry[];latest:TrainingEntry[];total:number;page:number;exported:number;published:number;deletedTotal?:number;historyTotal?:number;quota?:TrainingQuota|null;customerQueue?:TrainingCustomerQueue|null};
/** Only server-issued, internally consistent rolling-window metadata can resume a loop. */
export function trainingQuota(value:unknown):TrainingQuota|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(v.limit!==12||v.researchLimit!==4||v.autoLimit!==120||v.autoIntervalSeconds!==30||v.autoQuestionLimit!==120||typeof v.serverNow!=='string'||!Number.isFinite(Date.parse(v.serverNow)))return null;
 const validWindow=(used:unknown,remaining:unknown,at:unknown,seconds:unknown,limit:number,pacing=false)=>{
  if(typeof used!=='number'||!Number.isSafeInteger(used)||used<0||remaining!==Math.max(0,limit-used)||typeof seconds!=='number'||!Number.isInteger(seconds)||seconds<0||seconds>3600)return false;
  if(used<limit){if(!pacing||seconds===0)return at===null&&seconds===0;if(used===0||seconds>30)return false;}
  if(typeof at!=='string'||!Number.isFinite(Date.parse(at))||seconds<1)return false;
  const difference=(Date.parse(at)-Date.parse(v.serverNow as string))/1000;
  // PostgreSQL emits microseconds; JavaScript dates retain only milliseconds.
  return difference>0&&difference<=3600&&Math.abs(Math.ceil(difference)-seconds)<=1;
 };
 if(!validWindow(v.used,v.remaining,v.retryAt,v.retryAfterSeconds,12)||!validWindow(v.researchUsed,v.researchRemaining,v.researchRetryAt,v.researchRetryAfterSeconds,4)||!validWindow(v.autoUsed,v.autoRemaining,v.autoRetryAt,v.autoRetryAfterSeconds,120,true)||!validWindow(v.autoQuestionUsed,v.autoQuestionRemaining,v.autoQuestionRetryAt,v.autoQuestionRetryAfterSeconds,120))return null;
 return {limit:12,used:v.used as number,remaining:v.remaining as number,serverNow:v.serverNow,retryAt:v.retryAt as string|null,retryAfterSeconds:v.retryAfterSeconds as number,researchLimit:4,researchUsed:v.researchUsed as number,researchRemaining:v.researchRemaining as number,researchRetryAt:v.researchRetryAt as string|null,researchRetryAfterSeconds:v.researchRetryAfterSeconds as number,autoLimit:120,autoUsed:v.autoUsed as number,autoRemaining:v.autoRemaining as number,autoRetryAt:v.autoRetryAt as string|null,autoRetryAfterSeconds:v.autoRetryAfterSeconds as number,autoIntervalSeconds:30,autoQuestionLimit:120,autoQuestionUsed:v.autoQuestionUsed as number,autoQuestionRemaining:v.autoQuestionRemaining as number,autoQuestionRetryAt:v.autoQuestionRetryAt as string|null,autoQuestionRetryAfterSeconds:v.autoQuestionRetryAfterSeconds as number};
}
export function trainingQuotaRetry(quota:TrainingQuota|null,research:boolean|'auto'|'question'=false){
 if(!quota)return null;
 if(research==='auto')return quota.autoRetryAt&&quota.autoRetryAfterSeconds>0?{retryAt:quota.autoRetryAt,retryAfterSeconds:quota.autoRetryAfterSeconds}:null;
 if(research==='question')return quota.autoQuestionRetryAt&&quota.autoQuestionRetryAfterSeconds>0?{retryAt:quota.autoQuestionRetryAt,retryAfterSeconds:quota.autoQuestionRetryAfterSeconds}:null;
 const useResearch=research&&quota.researchRetryAfterSeconds>quota.retryAfterSeconds;
 const retryAt=useResearch?quota.researchRetryAt:quota.retryAt,retryAfterSeconds=useResearch?quota.researchRetryAfterSeconds:quota.retryAfterSeconds;
 return retryAt&&retryAfterSeconds>0?{retryAt,retryAfterSeconds}:null;
}
export const researchDomains=['bmet.gov.bd','boesl.gov.bd','probashi.gov.bd','hrsd.gov.sa','qiwa.sa','mofa.gov.sa'];
export function trainingTopic(v:unknown):TrainingTopic{if(typeof v!=='string'||!Object.hasOwn(trainingTopics,v))throw Error('INVALID_TRAINING_INPUT');return v as TrainingTopic;}
export function trainingSource(value:unknown):TrainingSource|null{
 if(!value||typeof value!=='object')return null;const v=value as Record<string,unknown>;
 try{if(typeof v.url!=='string'||v.url.length>1500)return null;const u=new URL(v.url);if(u.protocol!=='https:'||u.username||u.password||!researchDomains.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return null;
 u.hash='';for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key))u.searchParams.delete(key);
 return {title:typeof v.title==='string'&&v.title.trim()?v.title.slice(0,200):u.hostname,url:u.href};}catch{return null;}
}
export function trainingLesson(value:unknown):TrainingLesson{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_TRAINING_LESSON');const v=value as Record<string,unknown>;
 if(Object.keys(v).some(k=>!['title','category','rule','customerQuestion','preferredAnswer'].includes(k))||!['needs','fee_scope','objection','clarity','repetition','next_step','voice_script'].includes(String(v.category)))throw Error('INVALID_TRAINING_LESSON');
 const rule=safeText(v.rule,1000);if(/[0-9০-৯]|https?:|@|\{\{|\}\}/i.test(rule))throw Error('INVALID_TRAINING_LESSON');
 return {title:safeText(v.title,160),category:v.category as TrainingLesson['category'],rule,customerQuestion:safeText(v.customerQuestion,2000),preferredAnswer:safeText(v.preferredAnswer,2000)};
}
export function customerTeaching(value:unknown):CustomerTeaching{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_CUSTOMER_TEACHING');const v=value as Record<string,unknown>;
 if(Object.keys(v).some(k=>!['question','answer','communicationRule'].includes(k)))throw Error('INVALID_CUSTOMER_TEACHING');
 const result={question:safeText(v.question,700),answer:safeText(v.answer,2000),communicationRule:safeText(v.communicationRule,600,false)};
 const text=Object.values(result).join(' ');
 if(/https?:|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\{\{|\}\}|(?:password|api[_ -]?key|access[_ -]?token|পাসওয়ার্ড|পাসওয়ার্ড)\s*[:=]/iu.test(text))throw Error('SENSITIVE_CUSTOMER_TEACHING');
 if(/[0-9০-৯]|https?:|@/u.test(result.communicationRule))throw Error('INVALID_CUSTOMER_TEACHING');
 return result;
}
export function trainingOutput(value:unknown,kind:'start'|'answer'|'research'):Omit<TrainingOutput,'sources'|'researchSummary'|'researchedAt'>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('TRAINING_RESPONSE_INVALID');const v=value as Record<string,unknown>;
 if(Object.keys(v).some(k=>!['reply','question','learned','factsToReview','lesson','customerTeaching'].includes(k)))throw Error('TRAINING_RESPONSE_INVALID');
 const list=(input:unknown)=>{if(!Array.isArray(input)||input.length>6)throw Error('TRAINING_RESPONSE_INVALID');return input.map(x=>safeText(x,500));};
 if(kind!=='answer'&&(v.lesson!==null||v.customerTeaching!=null))throw Error('TRAINING_RESPONSE_INVALID');
 return {reply:safeText(v.reply,1800),question:safeText(v.question,700),learned:list(v.learned),factsToReview:list(v.factsToReview),lesson:v.lesson===null?null:trainingLesson(v.lesson),customerTeaching:v.customerTeaching==null?null:customerTeaching(v.customerTeaching)};
}
