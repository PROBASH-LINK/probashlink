import {effectivePermissions,type Authority} from '../access-control/policy';
import {isPermissionKey,type PermissionKey} from '../access-control/registry';
import {agencyKey,pageSize} from '../central-dashboard/data';
import {keysOnly,object,positiveId,revision,safeText} from '../agency-dashboard/data';
import {AccessError} from '../security/access';
import {editPermission,isMarketingSection,isRecordSection,marketingAssignmentBinding,sectionsFor,taskStatuses,
  type MarketingAction,type MarketingAssignment,type MarketingDetail,type MarketingMetric,type MarketingRow,type MarketingSection,
  type MarketingWorkspace,type RecordSection} from './contract';

export const invalid=():never=>{throw new AccessError(400,'INVALID_MARKETING_REQUEST');};
const denied=():never=>{throw new AccessError(403,'MARKETING_ACCESS_DENIED');};
export const unavailable=():never=>{throw new AccessError(503,'MARKETING_SOURCE_UNAVAILABLE');};
export function rpcFailure(error:{code?:string;message?:string},write=false):never {
  if(error.code==='28000')throw new AccessError(401,'SIGN_IN_REQUIRED');
  if(error.code==='42501'||error.code==='P0002')return denied();
  if(error.code==='22023'||error.code==='22007')return invalid();
  if(['40001','23505','PT409'].includes(error.code??''))throw new AccessError(409,'MARKETING_RECORD_CHANGED');
  if(error.code==='55000'&&write)throw new AccessError(409,'MARKETING_WORKFLOW_PAUSED');
  return unavailable();
}
const time=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const quantity=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const states=['available','empty','unavailable','denied'] as const;
function state(v:unknown){return states.find(s=>v===s)??unavailable();}
export function queryKeys(p:URLSearchParams,allowed:string[]){
  if([...p.keys()].some(k=>!allowed.includes(k)||p.getAll(k).length!==1))return invalid();
}
export function marketingContext(raw:unknown,choices:Authority[]){
  if(!choices.length||!choices.every(a=>a.role==='marketing_staff'&&!a.platformMaster&&agencyKey(a.agencyId)&&a.userId===choices[0].userId&&effectivePermissions(a).includes('marketing.dashboard.view')))return denied();
  if(!object(raw)||raw.userId!==choices[0].userId||!time(raw.asOf)||!Array.isArray(raw.assignments))return unavailable();
  const map=new Map(choices.map(a=>[a.agencyId,a])),seen=new Set<string>();
  if(map.size!==choices.length)return denied();
  const assignments=raw.assignments.map((x):MarketingAssignment=>{
    if(!object(x)||x.role!=='marketing_staff'||!agencyKey(x.agencyId)||!safeText(x.name,200)||!Array.isArray(x.permissions)||
      !x.permissions.every(isPermissionKey)||new Set(x.permissions).size!==x.permissions.length)return unavailable();
    const actor=map.get(x.agencyId);if(!actor||seen.has(x.agencyId))return denied();seen.add(x.agencyId);
    const permissions=effectivePermissions(actor);
    if(permissions.length!==x.permissions.length||x.permissions.some(k=>!permissions.includes(k)))throw new AccessError(409,'MARKETING_ASSIGNMENTS_CHANGED');
    return {role:'marketing_staff',agencyId:x.agencyId,name:x.name,permissions};
  });
  if(seen.size!==map.size)throw new AccessError(409,'MARKETING_ASSIGNMENTS_CHANGED');
  return {userId:choices[0].userId,asOf:raw.asOf,assignments,binding:marketingAssignmentBinding(assignments)};
}
export function requireSection(agency:string,section:MarketingSection,a:Authority){
  if(a.role!=='marketing_staff'||a.agencyId!==agency||a.platformMaster||!sectionsFor(effectivePermissions(a)).includes(section))return denied();
}
export const sourceSection=(section:MarketingSection)=>section==='reports'?'analytics':section;
export function workspaceQuery(p:URLSearchParams){
  queryKeys(p,['agency','section','q','status','page']);
  const agency=p.get('agency'),section=p.get('section'),query=(p.get('q')??'').trim(),filter=(p.get('status')??'').trim(),page=p.get('page')??'0';
  if(!agencyKey(agency)||!isMarketingSection(section)||(query&&!safeText(query,80))||(filter&&!safeText(filter,40))||
    !/^(0|[1-9]\d{0,3})$/.test(page)||Number(page)*pageSize>100000)return invalid();
  const status=filter==='all'?'':filter;
  if(['overview','reports'].includes(section)&&(query||status||page!=='0'))return invalid();
  return {agency,section,query,status,page:Number(page)};
}
export function recordScope(agency:unknown,section:unknown,id:unknown){
  if(!agencyKey(agency)||!isRecordSection(section)||!positiveId(id))return invalid();return {agency,section,id};
}
const leadStatuses=['New','Interested','Follow Up','In Discussion','Talked Successfully','Will Visit Office','Qualified','Converted','Lost','Not Interested','Cancelled','No Answer'];
const statusValues=(section:RecordSection):readonly string[]=>section==='leads'?leadStatuses:taskStatuses;
const isAction=(a:unknown):a is MarketingAction=>a==='status'||a==='followup'||a==='note';
export function updateInput(b:Record<string,unknown>){
  const {agency,section,id}=recordScope(b.agency,b.section,b.id);
  if(section==='adLeads')return denied();
  if(!keysOnly(b,['agency','section','id','action','value','expected','confirmed'])||!isAction(b.action)||!revision(b.expected)||b.confirmed!==true)return invalid();
  if(b.action==='note'&&section!=='inquiries')return denied();
  const v=b.value;
  if(b.action==='status'&&(typeof v!=='string'||!statusValues(section).includes(v)))return invalid();
  if(b.action==='followup'&&v!==null&&!(section==='leads'?day(v):time(v)&&/(Z|[+-]\d{2}:\d{2})$/.test(v)&&Date.parse(v)>Date.now()))return invalid();
  if(b.action==='note'&&(typeof v!=='string'||v.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)))return invalid();
  return {agency,section,id,action:b.action,value:v,expected:b.expected};
}
const domainMetrics:Record<string,readonly PermissionKey[]>={
  leads:['lead.view'],newLeads:['lead.view'],assignedLeads:['lead.view'],adLeads:['lead.view'],inquiries:['inquiry.view'],pendingInquiries:['inquiry.view'],
  awaitingReply:['inquiry.view'],tasks:['staff.task.view'],today:['staff.task.view'],overdue:['staff.task.view'],completedTasks:['staff.task.view'],
  activity:['audit.view'],crmActivity:['audit.view','lead.view'],workActivity:['audit.view'],communicationActivity:['audit.view'],assignedStaff:['marketing.report.view','lead.view'],convertedLeads:['marketing.report.view','lead.view'],
  responseMinutes:['marketing.report.view','inquiry.view'],campaigns:['campaign.view'],campaignAssignedInquiries:['campaign.view','campaign.report.view','inquiry.view'],
  whatsappMessages:['whatsapp.view'],messengerMessages:['messenger.view'],facebookComments:['facebook.comment.view'],
};
const surfaces={whatsapp:'whatsapp.view',messenger:'messenger.view',facebook_comment:'facebook.comment.view'} as const;
function readMetric(m:unknown,permissions:readonly PermissionKey[]):MarketingMetric {
  if(!object(m)||!safeText(m.key,64)||!safeText(m.label,220))return unavailable();
  const required=Object.hasOwn(domainMetrics,m.key)?domainMetrics[m.key]:
    /^(leadStatus|leadSource)_[a-z0-9_]{1,40}$/.test(m.key)?['marketing.report.view','lead.view'] as const:undefined;
  if(!required)return unavailable();const s=state(m.state);
  const channelAllowed=m.key!=='communicationActivity'||permissions.includes('whatsapp.view')||permissions.includes('messenger.view');
  const workAllowed=m.key!=='workActivity'||permissions.includes('inquiry.view')||permissions.includes('staff.task.view');
  if((s==='denied'||s==='unavailable')?m.value!==null:!(m.key==='responseMinutes'?typeof m.value==='number'&&Number.isFinite(m.value)&&m.value>=0:quantity(m.value))||!channelAllowed||!workAllowed||!required.every(k=>permissions.includes(k))||(s==='empty'&&m.value!==0))return unavailable();
  return {key:m.key,label:m.label,state:s,value:m.value as number|null};
}
function readRow(raw:unknown,section:MarketingSection,permissions:readonly PermissionKey[]):MarketingRow {
  if(!object(raw)||!safeText(raw.id,150)||!safeText(raw.label,220)||!safeText(raw.status,80))return unavailable();
  if(isRecordSection(section)&&!positiveId(raw.id))return unavailable();
  const row:MarketingRow={id:raw.id,label:raw.label,status:raw.status};
  if(isRecordSection(section)){
    const names={leads:'Lead',adLeads:'Lead Ads',inquiries:'Inquiry',tasks:'Task'};
    row.label=names[section]+' #'+row.id;
  }
  if(raw.updatedAt!=null){if(!time(raw.updatedAt))return unavailable();row.updatedAt=raw.updatedAt;}
  if(raw.source!=null){if(!safeText(raw.source,80))return unavailable();row.source=raw.source;}
  if(raw.owner!=null){if(raw.owner!=='self')return unavailable();row.owner='self';}
  if(raw.followUpAt!==undefined){if(raw.followUpAt!==null&&!time(raw.followUpAt)&&!day(raw.followUpAt))return unavailable();row.followUpAt=raw.followUpAt;}
  if(section==='inbox'){
    const s=row.source;if(!s||!Object.hasOwn(surfaces,s)||!permissions.includes(surfaces[s as keyof typeof surfaces]))return unavailable();
    const channelLabel={whatsapp:'WhatsApp',messenger:'Messenger',facebook_comment:'Facebook'}[s as keyof typeof surfaces];
    const inquiry=row.label.slice((channelLabel+' · #').length);
    if(!row.label.startsWith(channelLabel+' · #')||!positiveId(inquiry)||!/^(inbound|outbound|comment)-[a-f0-9]{64}$/.test(row.id))return unavailable();
    if(s==='facebook_comment'){
      if(!row.id.startsWith('comment-')||!['open','edited','removed'].includes(row.status))return unavailable();
    }else{
      if(row.id.startsWith('comment-')||!['received','queued','sending','accepted','sent','delivered','read','failed','uncertain','unknown'].includes(row.status))return unavailable();
      if(raw.replyWindow!=='open'&&raw.replyWindow!=='closed'&&raw.replyWindow!=='unknown')return unavailable();
      if(raw.preference!=='stop_observed'&&raw.preference!=='unknown')return unavailable();
      if(raw.takeover!=='awaiting_staff'&&raw.takeover!=='staff_active'&&raw.takeover!=='unknown')return unavailable();
      row.replyWindow=raw.replyWindow;row.preference=raw.preference;row.takeover=raw.takeover;
    }
  }
  if(section==='campaigns'){
    if(row.source!=='campaign-routing'||!/^campaign-[a-f0-9]{64}$/.test(row.id)||!['routing_enabled','routing_disabled'].includes(row.status))return unavailable();
    if(raw.attributedInquiries!==undefined){
      if(!quantity(raw.attributedInquiries)||!domainMetrics.campaignAssignedInquiries.every(k=>permissions.includes(k)))return unavailable();
      row.attributedInquiries=raw.attributedInquiries;
    }
  }
  return row;
}
export function marketingWorkspace(raw:unknown,q:ReturnType<typeof workspaceQuery>,a:Authority):MarketingWorkspace {
  requireSection(q.agency,q.section,a);
  if(!object(raw)||raw.agencyId!==q.agency||raw.role!=='marketing_staff'||raw.section!==sourceSection(q.section)||!time(raw.asOf)||
    !Array.isArray(raw.metrics)||raw.metrics.length>120||!Array.isArray(raw.rows)||raw.rows.length>pageSize||typeof raw.hasMore!=='boolean'||
    !(raw.total===null||quantity(raw.total)))return unavailable();
  const s=state(raw.state);
  if(s==='denied')return denied();
  if((q.section==='overview'||q.section==='reports')&&(raw.rows.length||raw.hasMore))return unavailable();
  if((s==='empty'&&(raw.total!==0||raw.rows.length||raw.hasMore))||(s==='unavailable'&&(raw.total!==null||raw.rows.length||raw.hasMore)))return unavailable();
  const permissions=effectivePermissions(a),rows=raw.rows.map(r=>readRow(r,q.section,permissions)),metrics=raw.metrics.map(m=>readMetric(m,permissions));
  if(new Set(rows.map(r=>r.id)).size!==rows.length||new Set(metrics.map(m=>m.key)).size!==metrics.length)return unavailable();
  return {userId:a.userId,agencyId:q.agency,role:'marketing_staff',section:q.section,page:q.page,asOf:raw.asOf,state:s,total:raw.total,hasMore:raw.hasMore,rows,metrics};
}
export function marketingDetail(raw:unknown,q:ReturnType<typeof recordScope>,a:Authority,writes:boolean):MarketingDetail {
  requireSection(q.agency,q.section,a);
  if(!object(raw)||raw.agencyId!==q.agency||raw.role!=='marketing_staff'||raw.section!==q.section||raw.id!==q.id||
    (raw.revision!==null&&!revision(raw.revision))||!Array.isArray(raw.actions)||!raw.actions.every(isAction)||new Set(raw.actions).size!==raw.actions.length||
    !Array.isArray(raw.statusOptions)||!raw.statusOptions.every(v=>typeof v==='string'&&statusValues(q.section).includes(v))||!Array.isArray(raw.history)||raw.history.length>100)return unavailable();
  const permissions=effectivePermissions(a),canEdit=q.section!=='adLeads'&&permissions.includes(editPermission[q.section]);
  if((q.section!=='inquiries'&&raw.actions.includes('note'))||(raw.actions.length&&!raw.revision)||(!canEdit&&raw.actions.length)||(!raw.actions.includes('status')&&raw.statusOptions.length))return unavailable();
  const record=readRow(raw.record,q.section,permissions);if(record.id!==q.id)return unavailable();
  if(raw.note!=null&&(typeof raw.note!=='string'||raw.note.length>2000))return unavailable();
  const hs=state(raw.historyState),canAudit=permissions.includes('audit.view');
  if((!canAudit||hs!=='available')&&raw.history.length)return unavailable();
  const history=raw.history.map(h=>{
    if(!object(h)||!safeText(h.id,150)||!safeText(h.label,220)||!safeText(h.status,80)||!time(h.updatedAt))return unavailable();
    return {id:h.id,label:h.label,status:h.status,updatedAt:h.updatedAt};
  });
  return {userId:a.userId,role:'marketing_staff',agencyId:q.agency,section:q.section,id:q.id,record,revision:writes&&canEdit?raw.revision:null,
    actions:writes&&canEdit?raw.actions:[],statusOptions:writes&&canEdit?raw.statusOptions:[],note:canEdit?raw.note as string|null:null,
    history,historyState:canAudit?hs:'denied'};
}
