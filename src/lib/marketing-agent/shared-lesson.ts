// Copy only the reviewed lesson, never the owner's interview or customer examples.
export function sharedLessonDraft(value:{title:string;rule:string}){
 if(typeof value.title!=='string'||!value.title.trim()||value.title.length>160||typeof value.rule!=='string'||!value.rule.trim()||value.rule.length>1000)throw Error('INVALID_TRAINING_LESSON');
 return {title:value.title.trim(),content:value.rule.trim()};
}

// Current training publishes company Q&A separately; only its communication
// rule can seed a reviewed common draft. Older lesson drafts remain readable.
export function trainingCommonLesson(value:{title:string;customerTeaching?:{communicationRule:string}|null;lesson?:{title:string;rule:string}|null}){
 const rule=value.customerTeaching?.communicationRule?.trim();
 const draft=sharedLessonDraft(rule?{title:value.title,rule}:{title:value.lesson?.title??value.title,rule:value.lesson?.rule??''});
 return {title:draft.title,rule:draft.content};
}
