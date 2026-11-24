import {isPermissionKey, rolePermissionCeilings} from '@/lib/access-control/registry';
import {staffAssignmentBinding, staffRoles, type StaffAssignment, type StaffRole, type StaffSection, type StaffWorkspace} from '@/lib/staff-dashboard/contract';
import type {Copy,Language} from '@/components/central-dashboard/central-ui';
import {recordLabel, statusName} from '@/components/agency-dashboard/presentation';

export const roleLabels:Record<StaffRole,Copy>={
  finance_staff:['Finance Staff','অর্থ বিভাগের কর্মী'],operations_staff:['Operations Staff','পরিচালনা বিভাগের কর্মী'],team_leader:['Team Leader','দলনেতা'],
};
export const sectionLabels:Record<StaffSection,Copy>={
  overview:['Overview','সারসংক্ষেপ'],tasks:['My tasks','আমার কাজ'],activity:['My activity','আমার কার্যক্রম'],
  finance:['Finance','আর্থিক সারসংক্ষেপ'],receipts:['Money receipts','মানি রসিদ'],payments:['Recorded payments','নথিভুক্ত পেমেন্ট'],
  financeReport:['Financial reports','আর্থিক প্রতিবেদন'],passport:['Passports','পাসপোর্ট'],visa:['Visa','ভিসা'],
  medical:['Medical','মেডিকেল'],bmet:['BMET','বিএমইটি'],flight:['Flight','ফ্লাইট'],iqama:['Iqama follow-up','ইকামা ফলো-আপ'],
  documents:['Documents','নথি'],team:['My team','আমার দল'],teamTasks:['Team tasks & follow-ups','দলের কাজ ও ফলো-আপ'],
  teamActivity:['Team activity','দলের কার্যক্রম'],teamReport:['Team reports','দলের প্রতিবেদন'],applicants:['Team applicants','দলের আবেদনকারী'],
};
const metrics:Record<string,Copy>={
  ...sectionLabels, finance:['Assigned finance files','অর্পিত আর্থিক ফাইল'],financeReport:['Approved receipts','অনুমোদিত রসিদ'],
  teamReport:['Team completions','দলের সম্পন্ন কাজ'],approvedAmount:['Recorded approved amount','নথিভুক্ত অনুমোদিত অর্থ'],
  teamOverdue:['Overdue team follow-ups','দলের মেয়াদ পেরোনো ফলো-আপ'],overdue:['Overdue follow-ups','মেয়াদ পেরোনো ফলো-আপ'],pending:['Pending','অপেক্ষমাণ'],
  outstandingDue:['Verified outstanding due','যাচাইকৃত বকেয়া'],missingDocuments:['Missing documents','অনুপস্থিত নথি'],
  tasks:['Assigned follow-ups','অর্পিত ফলো-আপ'],teamTasks:['Team follow-ups','দলের ফলো-আপ'],
};
export function metricLabel(key:string,fallback:string,language:Language) {return metrics[key]?.[language==='bn'?1:0]??recordLabel(fallback,language);}
const staffStatuses:Record<string,Copy>={in_progress:['In progress','চলমান'],under_review:['Under review','পর্যালোচনাধীন'],not_booked:['Not booked','বুকিং হয়নি'],booking:['Booking','বুকিং চলছে'],
  assigned:['Assigned','অর্পিত'],not_selected:['Not selected','নির্বাচিত হয়নি'],referred:['Referred','সুপারিশকৃত'],medical_fit:['Medical FIT','মেডিকেল ফিট']};
const events:Record<string,Copy>={'medical.workflow.updated':['Medical processing status updated','মেডিকেল প্রসেসিংয়ের অবস্থা হালনাগাদ'],
  'flight.workflow.updated':['Flight processing status updated','ফ্লাইট প্রসেসিংয়ের অবস্থা হালনাগাদ'],inquiry_work_updated:['Inquiry updated','ইনকোয়ারি হালনাগাদ'],inquiry_completed:['Inquiry completed','ইনকোয়ারি সম্পন্ন'],
  followup_scheduled:['Follow-up scheduled','ফলো-আপ নির্ধারিত'],followup_cleared:['Follow-up cleared','ফলো-আপের তারিখ মুছে ফেলা হয়েছে'],
  'receipt.posted':['Receipt posted','রসিদ নথিভুক্ত'],assigned:['Assignment','দায়িত্ব বরাদ্দ'],reassigned:['Reassignment','দায়িত্ব পুনর্বণ্টন']};
export function statusLabel(value:string,language:Language) {return staffStatuses[value.trim().toLowerCase().replace(/[ -]+/g,'_')]?.[language==='bn'?1:0]??statusName(value,language);}
export function rowText(value:string,language:Language) {
  if(events[value])return events[value][language==='bn'?1:0];
  if(language==='bn'){
    if(value==='Workload unavailable')return 'কাজের পরিমাণ যাচাই করা যায়নি';
    const workload=/^Open (\d+) · Overdue (\d+) · Completed (\d+)$/.exec(value);
    if(workload){
      const number=(v:string)=>Number(v).toLocaleString('bn-BD');
      return 'চলমান '+number(workload[1])+' · মেয়াদ পেরিয়েছে '+number(workload[2])+' · সম্পন্ন '+number(workload[3]);
    }
  }
  if(language==='en'){
    const parts=/^(টিমের কাজ|কাজ|আবেদন|পেমেন্ট|পাসপোর্ট) #\s*(\d+)$/.exec(value);
    const labels:Record<string,string>={'টিমের কাজ':'Team task','কাজ':'Task','আবেদন':'Application','পেমেন্ট':'Payment','পাসপোর্ট':'Passport'};
    if(parts)return labels[parts[1]]+' #'+parts[2];
  }
  return recordLabel(value,language);
}

export function readAssignments(raw:unknown):StaffAssignment[]|null {
  if(!raw||typeof raw!=='object'||!('assignments' in raw)||!Array.isArray(raw.assignments))return null;
  const seen=new Set<string>();
  for(const a of raw.assignments) {
    if(!a||!staffRoles.some(role=>role===a.role)||typeof a.agencyId!=='string'||!a.agencyId.trim()||
      typeof a.name!=='string'||!a.name.trim()||!Array.isArray(a.permissions))return null;
    const role:StaffRole=a.role;
    if(!a.permissions.every((key:unknown)=>isPermissionKey(key)&&rolePermissionCeilings[role].includes(key)))return null;
    const id=JSON.stringify([role,a.agencyId]);
    if(seen.has(id))return null;
    seen.add(id);
  }
  if(!('userId' in raw)||typeof raw.userId!=='string'||!raw.userId||!('asOf' in raw)||typeof raw.asOf!=='string'||
    !Number.isFinite(Date.parse(raw.asOf))||!('binding' in raw)||raw.binding!==staffAssignmentBinding(raw.assignments))return null;
  return raw.assignments;
}
export type Choice={role?:string;agency?:string};
export function selectedGrant(assignments:readonly StaffAssignment[],choice:Choice) {
  const matches=assignments.filter(a=>(choice.role===undefined||a.role===choice.role)&&(choice.agency===undefined||a.agencyId===choice.agency));
  return {selected:matches.length===1?matches[0]:null,matches};
}
export type Filter={q:string;status:string;page:number};
export const firstPage:Filter={q:'',status:'',page:0};
export function workspaceUrl(scope:StaffAssignment,section:StaffSection,filter:Filter) {
  const p=new URLSearchParams({role:scope.role,agency:scope.agencyId,section,page:String(filter.page)});
  if(filter.q)p.set('q',filter.q);
  if(filter.status)p.set('status',filter.status);
  return '/api/staff-dashboard/workspace?'+p;
}
export function readWorkspace(input:unknown,userId:string,scope:StaffAssignment,section:StaffSection,page:number):StaffWorkspace|null {
  if(!input||typeof input!=='object')return null;
  const r=input as StaffWorkspace;
  if(r.userId!==userId||r.role!==scope.role||r.agencyId!==scope.agencyId||r.section!==section||r.page!==page||
    !Array.isArray(r.rows)||!Array.isArray(r.metrics)||typeof r.hasMore!=='boolean'||
    !['available','empty','unavailable','denied'].includes(r.state)||!Number.isFinite(Date.parse(r.asOf)))return null;
  return r;
}
