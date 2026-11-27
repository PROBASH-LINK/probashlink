/** Stored-event intake only; callers cannot supply customer, routing or identity facts. */
export type OfficialIntakeRequest={kind:'intake';id:string;evidence:string};
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const id=(value:unknown):value is string=>typeof value==='string'&&/^[1-9]\d{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;
export function parseOfficialIntakeRequest(value:unknown):OfficialIntakeRequest|null {
 if(!record(value)||Object.keys(value).some(key=>!['kind','id','evidence'].includes(key))||value.kind!=='intake'||!id(value.id)||typeof value.evidence!=='string')return null;
 const evidence=value.evidence.trim();
 return evidence.length>=5&&evidence.length<=500?{kind:'intake',id:value.id,evidence}:null;
}
export function parseOfficialIntakeResult(value:unknown,request:OfficialIntakeRequest) {
 if(!record(value)||value.kind!=='intake'||value.id!==request.id||!id(value.inquiry)||typeof value.thread!=='string'||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.thread)||
  !['bound','context_required'].includes(String(value.state)))return null;
 return {kind:'intake' as const,id:request.id,inquiry:value.inquiry,thread:value.thread,state:value.state as 'bound'|'context_required'};
}
