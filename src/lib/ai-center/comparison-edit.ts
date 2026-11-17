import type {LearningDraft,LearningEvaluation,ComparisonCase} from './learning-model';
export type ComparisonEdit={caseId:string;current:string;candidate:string;lesson:string;reviewed:boolean};
export function comparisonEditInput(edit:ComparisonEdit,evaluation:LearningEvaluation,draft:LearningDraft){
 const item=evaluation.results?.cases?.find(c=>c.id===edit.caseId);
 if(evaluation.state!=='complete'||!item||draft.id!==evaluation.draft_id||draft.fingerprint!==evaluation.fingerprint)throw Error('DRAFT_CHANGED');
 if(!edit.reviewed)throw Error('সম্পাদিত উত্তর ও lesson-এর তথ্য এবং privacy review সম্পন্ন করুন।');
 const fields=[edit.current,edit.candidate,edit.lesson];
 if(fields.some(v=>typeof v!=='string'||!v.trim())||edit.current.length>2000||edit.candidate.length>2000||edit.lesson.length>1000||item.question.length>2000)throw Error('উত্তর সর্বোচ্চ ২,০০০ এবং lesson সর্বোচ্চ ১,০০০ অক্ষরে লিখুন।');
 if(/[0-9০-৯]|https?:|@|\{\{|\}\}/i.test(edit.lesson))throw Error('LESSON_FACT_OR_CONTACT');
 return {item,current:edit.current.trim(),candidate:edit.candidate.trim(),lesson:edit.lesson.trim()};
}
export async function saveComparisonEdit(edit:ComparisonEdit,evaluation:LearningEvaluation,draft:LearningDraft,channel:string,write:(operation:string,data:Record<string,unknown>)=>Promise<Record<string,unknown>>,feedbackCache:Map<string,string>){
 const input=comparisonEditInput(edit,evaluation,draft);
 const feedback={question:input.item.question,reply:input.current,reason:`Compare & review থেকে সম্পাদিত তুলনা: ${evaluation.id} / ${input.item.id}। মূল পরীক্ষার ফল অপরিবর্তিত।`,channel:['whatsapp','messenger','website'].includes(channel)?channel:'website',redactionReviewed:true};
 const binding=JSON.stringify(feedback);let feedbackId=feedbackCache.get(binding);
 if(!feedbackId){const result=await write('feedback.create',feedback);const id=(result.feedback as {id?:unknown}|undefined)?.id;if(typeof id!=='string'||!id)throw Error('Feedback সংরক্ষণের ফল নিশ্চিত হয়নি।');feedbackId=id;feedbackCache.set(binding,id);}
 const form={feedbackId,title:`${draft.title.slice(0,140)} · সম্পাদিত`,category:draft.category,lesson:input.lesson,correctedAnswer:input.candidate};
 const result=await write('draft.save',form);
 if(typeof result.draftId!=='string'||!Number.isSafeInteger(result.revision))throw Error('নতুন draft সংরক্ষণের ফল নিশ্চিত হয়নি।');
 return {...form,id:result.draftId,revision:result.revision as number};
}
export function beginComparisonEdit(item:ComparisonCase,lesson:string):ComparisonEdit{return {caseId:item.id,current:item.current,candidate:item.candidate,lesson,reviewed:false};}
