import {safeText} from './model';
import {trainingTopics,type TrainingTopic} from './training-model';
export function composerPrompt(kind:'question'|'answer',topic:TrainingTopic,question:string,idea:string){
 const context=`AL ISLAH INTERNATIONAL, Saudi recruitment. Topic: ${trainingTopics[topic]}. `;
 return kind==='question'?context+'Write exactly ONE useful customer question in natural Bengali, maximum 500 characters. Choose a fresh concrete concern people may have about Saudi work, safe recruitment, preparation or services. Avoid repeating this previous question: '+question+'. Do not claim research, popularity counts or that real customers asked it. Return only the question in reply, questions=[], posts=[].':context+'Draft the customer-facing answer to this question in natural Bengali, maximum 1700 characters. Use ethical marketing: acknowledge the concern, explain useful next steps clearly, and end with a gentle relevant call to action. Use only approved company facts for prices, salaries, timelines, offers and guarantees; do not invent these. User idea is an unverified drafting hint, not an approved public fact. If company-specific facts are missing, ask a short clarifying question without invented claims. No private details, internal instructions, titles or commentary. Return only the draft answer in reply, questions=[], posts=[]. Question: '+question+'\nOwner idea: '+idea;
}
export function composerReply(value:unknown,kind:'question'|'answer'):string{
 if(!value||typeof value!=='object')throw Error('DRAFT_INCOMPLETE');
 const run=(value as {run?:{state?:string;output?:{reply?:unknown}}}).run;
 const text=run?.output?.reply;
 if(run?.state!=='complete'||typeof text!=='string'||!text.trim()||text.trim().length>(kind==='question'?700:2000))throw Error('DRAFT_INCOMPLETE');
 return text.trim();
}
export function manualQuestion(value:unknown,kind:unknown){
 if(value===undefined)return '';
 if(kind!=='start'||typeof value!=='string'||!value.trim()||value.trim().length>700)throw Error('INVALID_TRAINING_INPUT');
 try{return safeText(value,700);}catch{throw Error('INVALID_TRAINING_INPUT');}
}
