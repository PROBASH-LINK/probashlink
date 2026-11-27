/** Master Meta triage: presentation validation and request shaping only.
 * Authority lives in the Central RPCs app_master_meta_triage / app_master_meta_bind,
 * which verify the Master identity and re-read the inquiry under lock. */

export type TriageMessage={id:string;channel:string;account:string;peer:string;preview:string|null;receivedAt:string};
export type TriageInteraction={surface:'comment'|'call';id:string;state:string;observedAt:string;body:string|null;post:string|null;parent:string|null;peer:string|null};
export type TriageInquiry={id:string;version:string;agency:string;staff:string;topic:string|null;peers:string|null};
export type MetaTriage={asOf:string;messages:TriageMessage[];interactions:TriageInteraction[];inquiries:TriageInquiry[]};
export type BindKind='message'|'dismiss'|'comment'|'call';
export type BindRequest={kind:BindKind;id:string;inquiry:string|null;version:string|null;evidence:string};
export type BindResult={kind:BindKind;id:string;state:'bound'|'dismissed';inquiry:string|null};

const MAX_BIGINT=9223372036854775807n;
const isRecord=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const isTimestamp=(value:unknown):value is string=>typeof value==='string'&&value.length<=48&&Number.isFinite(Date.parse(value));
const text=(value:unknown,max:number):value is string=>typeof value==='string'&&value.length>0&&value.length<=max;
/** null when absent, the string when valid, undefined when present but malformed. */
function optionalText(value:unknown,max:number):string|null|undefined {
 if(value===null||value===undefined)return null;
 return text(value,max)?value:undefined;
}

export const recordId=(value:unknown):value is string=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=MAX_BIGINT;
export const commentId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9_]{5,100}$/.test(value);
export const callId=(value:unknown):value is string=>typeof value==='string'&&/^wacid\.[A-Za-z0-9_+=/.-]{1,490}$/.test(value);
export const bindKinds:readonly BindKind[]=['message','dismiss','comment','call'];
export const isBindKind=(value:unknown):value is BindKind=>typeof value==='string'&&(bindKinds as readonly string[]).includes(value);

function message(row:unknown):TriageMessage|null {
 if(!isRecord(row)||!recordId(row.id)||!text(row.channel,20)||!text(row.account,40)||!text(row.peer,120)||!isTimestamp(row.received_at))return null;
 const preview=optionalText(row.preview,400);
 if(preview===undefined)return null;
 return {id:row.id,channel:row.channel,account:row.account,peer:row.peer,preview,receivedAt:row.received_at};
}

function interaction(row:unknown):TriageInteraction|null {
 if(!isRecord(row)||(row.surface!=='comment'&&row.surface!=='call')||!text(row.state,20)||!isTimestamp(row.observed_at))return null;
 if(row.surface==='comment'?!commentId(row.provider_id):!callId(row.provider_id))return null;
 const detail=isRecord(row.detail)?row.detail:{};
 const body=optionalText(detail.body,8000),post=optionalText(detail.post,120),parent=optionalText(detail.parent,120),peer=optionalText(detail.peer,120);
 if([body,post,parent,peer].includes(undefined))return null;
 return {surface:row.surface,id:row.provider_id as string,state:row.state,observedAt:row.observed_at,
  body:body??null,post:post??null,parent:parent??null,peer:peer??null};
}

function inquiry(row:unknown):TriageInquiry|null {
 if(!isRecord(row)||!recordId(row.id)||!recordId(row.version)||!text(row.agency,60)||!text(row.staff,60))return null;
 const topic=optionalText(row.topic,400),peers=optionalText(row.peers,2000);
 if(topic===undefined||peers===undefined)return null;
 return {id:row.id,version:row.version,agency:row.agency,staff:row.staff,topic,peers};
}

/** Returns null when the RPC answer does not match the agreed shape or exceeds its limits. */
export function parseMetaTriage(value:unknown):MetaTriage|null {
 if(!isRecord(value)||!isTimestamp(value.asOf)||!Array.isArray(value.messages)||!Array.isArray(value.interactions)||!Array.isArray(value.inquiries))return null;
 if(value.messages.length>50||value.interactions.length>50||value.inquiries.length>200)return null;
 const messages=value.messages.map(message),interactions=value.interactions.map(interaction),inquiries=value.inquiries.map(inquiry);
 if(messages.includes(null)||interactions.includes(null)||inquiries.includes(null))return null;
 const eventIds=new Set<string>();
 for(const row of messages as TriageMessage[]){if(eventIds.has('message:'+row.id))return null;eventIds.add('message:'+row.id);}
 for(const row of interactions as TriageInteraction[]){const key=row.surface+':'+row.id;if(eventIds.has(key))return null;eventIds.add(key);}
 const ids=new Set<string>();
 for(const row of inquiries as TriageInquiry[]){if(ids.has(row.id))return null;ids.add(row.id);}
 return {asOf:value.asOf,messages:messages as TriageMessage[],interactions:interactions as TriageInteraction[],inquiries:inquiries as TriageInquiry[]};
}

/** The browser re-checks the normalized route answer (camelCase keys) before rendering it. */
export function parseTriageResponse(value:unknown):(MetaTriage&{readOnly:boolean})|null {
 if(!isRecord(value)||!isTimestamp(value.asOf)||!Array.isArray(value.messages)||!Array.isArray(value.interactions)||!Array.isArray(value.inquiries))return null;
 if(value.messages.length>50||value.interactions.length>50||value.inquiries.length>200)return null;
 const messages:TriageMessage[]=[],interactions:TriageInteraction[]=[],inquiries:TriageInquiry[]=[];
 for(const row of value.messages){
  if(!isRecord(row)||!recordId(row.id)||!text(row.channel,20)||!text(row.account,40)||!text(row.peer,120)||!isTimestamp(row.receivedAt))return null;
  const preview=optionalText(row.preview,400);
  if(preview===undefined)return null;
  messages.push({id:row.id,channel:row.channel,account:row.account,peer:row.peer,preview,receivedAt:row.receivedAt});
 }
 for(const row of value.interactions){
  if(!isRecord(row)||(row.surface!=='comment'&&row.surface!=='call')||!text(row.state,20)||!isTimestamp(row.observedAt))return null;
  if(row.surface==='comment'?!commentId(row.id):!callId(row.id))return null;
  const body=optionalText(row.body,8000),post=optionalText(row.post,120),parent=optionalText(row.parent,120),peer=optionalText(row.peer,120);
  if(body===undefined||post===undefined||parent===undefined||peer===undefined)return null;
  interactions.push({surface:row.surface,id:row.id as string,state:row.state,observedAt:row.observedAt,body,post,parent,peer});
 }
 const eventIds=new Set<string>();
 for(const row of messages as TriageMessage[]){if(eventIds.has('message:'+row.id))return null;eventIds.add('message:'+row.id);}
 for(const row of interactions as TriageInteraction[]){const key=row.surface+':'+row.id;if(eventIds.has(key))return null;eventIds.add(key);}
 const ids=new Set<string>();
 for(const row of value.inquiries){
  const parsed=inquiry(row);
  if(!parsed||ids.has(parsed.id))return null;
  ids.add(parsed.id);inquiries.push(parsed);
 }
 return {asOf:value.asOf,messages,interactions,inquiries,readOnly:value.readOnly===true};
}

/** Accepts only the documented fields. Dismiss carries no inquiry; every other kind needs inquiry and version. */
/** Message decisions must also satisfy the existing triage audit constraint. */
export function validTriageEvidence(kind:BindKind,evidence:string):boolean {
 const length=evidence.trim().length;
 return length>=(kind==='message'||kind==='dismiss'?5:1)&&length<=500;
}

export function parseBindRequest(input:unknown):BindRequest|null {
 if(!isRecord(input)||Object.keys(input).some(key=>!['kind','id','inquiry','version','evidence'].includes(key)))return null;
 const {kind,id,evidence}=input;
 if(!isBindKind(kind)||typeof evidence!=='string')return null;
 const note=evidence.trim();
 if(!validTriageEvidence(kind,note)||note!==evidence.replace(/^\s+|\s+$/g,''))return null;
 if(typeof id!=='string'||(kind==='comment'?!commentId(id):kind==='call'?!callId(id):!recordId(id)))return null;
 const inquiry=input.inquiry??null,version=input.version??null;
 if(kind==='dismiss'){if(inquiry!==null||version!==null)return null;return {kind,id,inquiry:null,version:null,evidence:note};}
 if(!recordId(inquiry)||!recordId(version))return null;
 return {kind,id,inquiry,version,evidence:note};
}

export function parseBindResult(value:unknown,request:BindRequest):BindResult|null {
 if(!isRecord(value)||value.kind!==request.kind||value.id!==request.id)return null;
 if(request.kind==='dismiss')return value.state==='dismissed'?{kind:request.kind,id:request.id,state:'dismissed',inquiry:null}:null;
 if(value.state!=='bound'||value.inquiry!==request.inquiry)return null;
 return {kind:request.kind,id:request.id,state:'bound',inquiry:request.inquiry};
}

/** HTTP status and stable error code for a Central RPC failure. */
export function triageFailure(error:{code?:string|null;message?:string|null}):{status:400|403|409|503;error:string} {
 const message=error.message??'';
 if(error.code==='42501'&&!message.includes('INQUIRY_ASSIGNMENT_CHANGED'))return {status:403,error:'META_TRIAGE_DENIED'};
 if(error.code==='22023')return {status:400,error:message.includes('EVENT_SCOPE_MISMATCH')?'META_TRIAGE_RECORD_NOT_FOUND':'INVALID_TRIAGE'};
 if(['55000','23505','40001','42501'].includes(error.code??''))return {status:409,error:'META_TRIAGE_STATE_CHANGED'};
 return {status:503,error:'META_TRIAGE_UNAVAILABLE'};
}

/** Marketplace topics arrive as JSON arrays such as ["saudi","drive","driver"]; show them as words. */
export function topicLabel(topic:string|null):string|null {
 if(!topic)return null;
 try{
  const parsed:unknown=JSON.parse(topic);
  if(Array.isArray(parsed)&&parsed.every(part=>typeof part==='string'))
   return parsed.map(part=>part.replace(/[-_]+/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase())).join(' · ')||null;
 }catch{/* plain text topic */}
 return topic;
}

export function inquiryLabel(row:TriageInquiry):string {
 const topic=topicLabel(row.topic);
 return `#${row.id} · ${row.agency} · staff ${row.staff}${topic?` · ${topic}`:''}`;
}
