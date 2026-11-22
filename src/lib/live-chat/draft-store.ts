export type DraftScope={userId:string;company:'alislah'|'thawabet'|'srp'|'mahmuda'|'ayman';organizationId?:string};
export type DraftSubmission={body:string;requestId:string;state:'sending'|'needs_review'|'failed'};
export type DraftEntry={version:1;text:string;revision:string;updatedAt:number;submission?:DraftSubmission};
export type DraftSnapshot={entry:DraftEntry|null;saved:boolean;enabled:boolean};
export type DraftAttempt={scope:string;conversation:string;rawText:string;revision:string;body:string;requestId:string;previousUncertain?:boolean};
export type DraftStorage=Pick<Storage,'length'|'key'|'getItem'|'setItem'|'removeItem'>;
export const draftStoragePrefix='probashlink.chat-draft.v1:';
export const draftClearEvent='probashlink-drafts-cleared';
export const draftRetention=30*24*60*60*1000;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function draftScopeKey(value:unknown):string|null{
 const scope=value as DraftScope|null;
 if(!scope||!uuid.test(scope.userId)||!['alislah','thawabet','srp','mahmuda','ayman'].includes(scope.company)||(scope.organizationId!==undefined&&!uuid.test(scope.organizationId)))return null;
 return JSON.stringify([scope.userId.toLowerCase(),scope.company,scope.organizationId?.toLowerCase()||'']);
}
export function validDraftConversation(value:string){return uuid.test(value);}
export function validDraftKey(value:string,scope:DraftScope|null){
 return validDraftConversation(value)||(scope?.company==='mahmuda'&&/^central-inquiry:[1-9]\d{0,15}:(?:0|[1-9]\d{0,18})$/.test(value));
}
function decode(value:string|null,now:number):DraftEntry|null{
 try{
  if(!value||value.length>16000)return null;
  const entry=JSON.parse(value) as DraftEntry;
  if(entry.version!==1||typeof entry.text!=='string'||entry.text.length>1900||typeof entry.revision!=='string'||!entry.revision||entry.revision.length>128||!Number.isFinite(entry.updatedAt)||entry.updatedAt>now+60000)return null;
  if(entry.submission&&(typeof entry.submission.body!=='string'||!entry.submission.body.trim()||entry.submission.body.length>1900||!uuid.test(entry.submission.requestId)||!['sending','needs_review','failed'].includes(entry.submission.state)))return null;
  // Uncertain sends retain their request identity until reviewed. Expiry must
  // not turn a retry into an unrelated second delivery.
  if(now-entry.updatedAt>draftRetention&&!entry.submission)return null;
  return entry;
 }catch{return null;}
}
export function clearStoredDrafts(storage:DraftStorage){
 for(let index=storage.length-1;index>=0;index--){const key=storage.key(index);if(key?.startsWith(draftStoragePrefix))storage.removeItem(key);}
}
export class DraftSubmissionConflict extends Error{constructor(){super('Check the previous message status before sending a different reply.');}}
export function createDraftStore(storage:()=>DraftStorage,scope:DraftScope,options:{now?:()=>number;revision?:()=>string;limit?:number}={}){
 const scopeKey=draftScopeKey(scope);if(!scopeKey)throw Error('Verified draft identity required');
 const now=options.now||Date.now,revision=options.revision||(()=>crypto.randomUUID()),limit=options.limit||100;
 const memory=new Map<string,DraftEntry|null>(),durable=new Map<string,boolean>(),listeners=new Set<()=>void>(),snapshots=new Map<string,DraftSnapshot>();let saved=true,enabled=true;
 const notify=()=>{for(const listener of listeners)listener();};
 const scopePrefix=`${draftStoragePrefix}${encodeURIComponent(scopeKey)}:`;
 const key=(conversation:string)=>`${scopePrefix}${conversation.toLowerCase()}`;
 function requireConversation(conversation:string){if(!validDraftKey(conversation,scope))throw Error('Verified conversation required');}
 function entries(store:DraftStorage){
  const rows:{key:string;entry:DraftEntry}[]=[];
  for(let index=store.length-1;index>=0;index--){const name=store.key(index);if(!name?.startsWith(draftStoragePrefix))continue;const entry=decode(store.getItem(name),now());if(!entry)store.removeItem(name);else rows.push({key:name,entry});}
  return rows.sort((a,b)=>a.entry.updatedAt-b.entry.updatedAt);
 }
 function persist(conversation:string,entry:DraftEntry|null){
  if(!enabled)return;
  memory.set(conversation,entry);
  try{
   const store=storage(),name=key(conversation);
   if(!entry){store.removeItem(name);saved=true;durable.set(conversation,true);notify();return;}
   const victims:string[]=[],fresh=store.getItem(name)===null;
   if(fresh){const rows=entries(store);while(rows.length>=limit){const index=rows.findIndex(row=>!row.entry.submission);if(index<0)throw Error('Draft storage is full');victims.push(rows.splice(index,1)[0].key);}}
   // Write first: a quota failure must not erase another unsent draft.
   store.setItem(name,JSON.stringify(entry));
   for(const victim of victims){store.removeItem(victim);if(victim.startsWith(scopePrefix)){const id=victim.slice(scopePrefix.length);memory.delete(id);durable.delete(id);snapshots.delete(id);}}
   saved=true;
  }catch{saved=false;}
  durable.set(conversation,saved);
  notify();
 }
 function load(conversation:string):DraftEntry|null{
  if(!enabled)return null;
  requireConversation(conversation);if(memory.has(conversation)){saved=durable.get(conversation)??saved;return memory.get(conversation)||null;}
  let entry:DraftEntry|null=null;
  try{const store=storage(),name=key(conversation);entry=decode(store.getItem(name),now());if(!entry)store.removeItem(name);saved=true;}catch{saved=false;}
  durable.set(conversation,saved);
  if(entry?.submission?.state==='sending'){entry={...entry,submission:{...entry.submission,state:'needs_review'}};persist(conversation,entry);}else memory.set(conversation,entry);
  return entry;
 }
 function latest(conversation:string){
  // Successful sends compare with storage too, so another tab's newer draft
  // cannot be deleted by this tab's delayed response.
  if(durable.get(conversation)){try{const entry=decode(storage().getItem(key(conversation)),now());memory.set(conversation,entry);return entry;}catch{saved=false;durable.set(conversation,false);}}
  return load(conversation);
 }
 return {
  scope:scopeKey,load,get saved(){return saved;},get enabled(){return enabled;},
  snapshot(conversation:string):DraftSnapshot{const entry=load(conversation),stored=durable.get(conversation)??false,previous=snapshots.get(conversation);if(previous&&previous.entry===entry&&previous.saved===stored&&previous.enabled===enabled)return previous;const next={entry,saved:stored,enabled};snapshots.set(conversation,next);return next;},
  subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
  write(conversation:string,text:string){
   if(!enabled)return null;
   requireConversation(conversation);if(text.length>1900)throw Error('Reply is too long');const previous=latest(conversation);
   const entry={version:1 as const,text,revision:revision(),updatedAt:now(),...(previous?.submission?{submission:previous.submission}:{})};
   persist(conversation,text||entry.submission?entry:null);return text||entry.submission?entry:null;
  },
  prepare(conversation:string,reviewPrevious=false,expectedText?:string):DraftAttempt{
   if(!enabled)throw Error('Sign in again to write a reply.');
   const entry=latest(conversation);
   // A stale window must show the current draft before it can send that text.
   if(!reviewPrevious&&expectedText!==undefined&&entry?.text!==expectedText){notify();throw Error('Your draft changed in another window. Review it before sending.');}
   const body=reviewPrevious?entry?.submission?.body:entry?.text.trim();if(!entry||!body)throw Error('Write a reply first');
   if(entry.submission&&entry.submission.body!==body&&entry.submission.state!=='failed')throw new DraftSubmissionConflict();
   const requestId=entry.submission?.body===body?entry.submission.requestId:revision();
   persist(conversation,{...entry,updatedAt:now(),submission:{body,requestId,state:'sending'}});
   if(!durable.get(conversation)){memory.set(conversation,entry);notify();throw Error('Could not save message status on this device. Your draft is kept; free some space or try again.');}
   return {scope:scopeKey,conversation,body,requestId,revision:entry.text.trim()===body?entry.revision:'',rawText:entry.text,previousUncertain:entry.submission?.state==='needs_review'||entry.submission?.state==='sending'};
  },
  finish(attempt:DraftAttempt,state:'success'|'failed'|'needs_review'){
   if(!enabled)return null;
   if(attempt.scope!==scopeKey)return load(attempt.conversation);
   const entry=latest(attempt.conversation);if(!entry||entry.submission?.requestId!==attempt.requestId)return entry;
   if(state==='success'){
    const text=entry.revision===attempt.revision&&entry.text===attempt.rawText?'':entry.text;
    const next=text?{version:1 as const,text,revision:entry.revision,updatedAt:now()}:null;persist(attempt.conversation,next);return next;
   }
   const next={...entry,updatedAt:now(),submission:{...entry.submission,state:state==='failed'&&(attempt.previousUncertain||entry.submission.state==='needs_review')?'needs_review' as const:state}};persist(attempt.conversation,next);return next;
  },
  disable(){enabled=false;memory.clear();notify();},
 };
}
