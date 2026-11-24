import {isPermissionKey, type PermissionKey} from '@/lib/access-control/registry';
import type {Copy, Language} from '@/components/central-dashboard/central-ui';
import {resourceNames} from '@/components/central-dashboard/central-ui';
import {resourcesFor, type AgencySection, type AgencyView, type AgencyWorkspace} from '@/lib/agency-dashboard/contract';

export const areas = {
  overview: ['Overview','সারসংক্ষেপ'], staff:['Staff','কর্মী'], recruitment:['Recruitment','নিয়োগ ও প্রসেসিং'],
  finance:['Finance','আর্থিক তথ্য'], tasks:['Tasks','কাজ'], communications:['Communications','যোগাযোগ'],
  reports:['Reports & activity','রিপোর্ট ও কার্যক্রম'], settings:['Agency settings','এজেন্সি সেটিংস'],
} as const satisfies Record<string,Copy>;
export type Area = keyof typeof areas;
export type Assignment = {agencyId:string;name:string;state:'inherited'|'active';permissions:PermissionKey[]};
export function isArea(value:unknown): value is Area {return typeof value==='string' && Object.hasOwn(areas,value);}
export type Source = {view:AgencyView; resource:AgencySection};
export function sources(area:Area, permissions:PermissionKey[]):Source[] {
  const views:AgencyView[] = area==='reports'?['reports','audit']:[area];
  return views.flatMap(view=>resourcesFor(view,permissions).map(resource=>({view,resource})));
}

export function readContext(raw:unknown):Assignment[]|null {
  if (!raw||typeof raw!=='object'||!('assignments' in raw)||!Array.isArray(raw.assignments)||raw.assignments.length>1)return null;
  const seen=new Set<string>();
  for(const row of raw.assignments) {
    if (!row || typeof row.agencyId!=='string'||!row.agencyId.trim()||typeof row.name!=='string'||!row.name.trim()||
      seen.has(row.agencyId)||(row.state!=='inherited'&&row.state!=='active')||!Array.isArray(row.permissions)||!row.permissions.every(isPermissionKey))return null;
    seen.add(row.agencyId);
  }
  return raw.assignments;
}
export type Filter = {q:string;status:string;page:number};
export const firstPage:Filter = {q:'',status:'',page:0};
export function resourceUrl(agency:string,source:Source,filter:Filter) {
  const p=new URLSearchParams({agency,view:source.view,resource:source.resource,page:String(filter.page)});
  if(filter.q)p.set('q',filter.q);if(filter.status)p.set('status',filter.status);
  return '/api/agency-admin/workspace?'+p;
}
export function readPage(raw:unknown,agency:string,source:Source,page:number):AgencyWorkspace|null {
  if(!raw || typeof raw!=='object')return null;
  const value=raw as AgencyWorkspace;
  if(value.agencyId!==agency||value.view!==source.view||value.resource!==source.resource||value.page!==page||
    !Array.isArray(value.rows)||!Array.isArray(value.metrics)||typeof value.hasMore!=='boolean'||
    !['available','empty','unavailable','denied'].includes(value.state)||!Number.isFinite(Date.parse(value.asOf)))return null;
  return value;
}
const names:Record<string,Copy> = {
  ...resourceNames, overview:['Executive summary','নির্বাহী সারসংক্ষেপ'],staff:['Staff directory','কর্মী ডিরেক্টরি'],
  tasks:['Assigned tasks','অর্পিত কাজ'],audit:['Agency activity','এজেন্সির কার্যক্রম'],
  profile:['Agency profile','এজেন্সির প্রোফাইল'],preferences:['Operational preferences','পরিচালনাগত পছন্দ'],
  notifications:['Notification delivery','বিজ্ঞপ্তি ডেলিভারি'],conversations:['Assigned conversations','অর্পিত কথোপকথন'],
  pending:['Pending receipts','অপেক্ষমাণ রিসিট'],medicalFit:['Medical FIT','মেডিকেল ফিট'],visaStamped:['Visa stamping','ভিসা স্ট্যাম্পিং'],
  flightConfirmed:['Confirmed flights','নিশ্চিত ফ্লাইট'],bmetPermission:['BMET permission','বিএমইটি অনুমতি'],
  pendingInvitations:['Staff invitations awaiting a reply','কর্মীর উত্তরের অপেক্ষায় থাকা আমন্ত্রণ'],
  pendingStaffApprovals:['Accepted staff invitations awaiting your approval','আপনার চূড়ান্ত অনুমোদনের অপেক্ষায় থাকা গৃহীত কর্মী আমন্ত্রণ'],
  overdue:['Overdue follow-ups','মেয়াদ পেরোনো ফলো-আপ'],outstandingDue:['Verified outstanding due','যাচাইকৃত বকেয়া'],
};
const statuses:Record<string,Copy> = {
  active:['Active','সক্রিয়'],new:['New','নতুন'],open:['Open','খোলা'],in_progress:['In progress','চলমান'],
  waiting_customer:['Waiting for customer','গ্রাহকের অপেক্ষায়'],completed:['Completed','সম্পন্ন'],available:['Available','যাচাইকৃত'],
  empty:['Verified empty','যাচাইকৃত শূন্য'],unavailable:['Source unavailable','উৎস অনুপলব্ধ'],denied:['Access denied','অনুমতি নেই'],
  suspended:['Suspended','স্থগিত'],revoked:['Revoked','প্রত্যাহৃত'],expired:['Expired','মেয়াদ শেষ'],pending:['Pending','অপেক্ষমাণ'],
  accepted:['Accepted','গৃহীত'],fulfilled:['Fulfilled','কার্যকর হয়েছে'],declined:['Declined','প্রত্যাখ্যাত'],
  published:['Published','প্রকাশিত'],unpublished:['Unpublished','অপ্রকাশিত'],not_approved:['Unapproved','অনুমোদনহীন'],
  enabled:['Enabled','চালু'],disabled:['Disabled','বন্ধ'],verified:['Verified','যাচাইকৃত'],unverified:['Unverified','যাচাই হয়নি'],
  received:['Received','গৃহীত'],sent:['Sent','পাঠানো হয়েছে'],delivered:['Delivered','পৌঁছেছে'],read:['Read','পড়া হয়েছে'],
  failed:['Failed','ব্যর্থ'],unknown:['Unknown','অজানা'],uncertain:['Unconfirmed','অনিশ্চিত'],queued:['Queued','সারিতে'],sending:['Sending','পাঠানো হচ্ছে'],
  selected:['Selected','নির্বাচিত'],other:['Other','অন্যান্য'],
  confirmed:['Confirmed','নিশ্চিত'],scheduled:['Scheduled','নির্ধারিত'],issued:['Issued','ইস্যু হয়েছে'],missing:['Missing','অনুপস্থিত'],
  recorded:['Recorded','নথিভুক্ত'],on_leave:['On leave','ছুটিতে'],overdue:['Overdue','মেয়াদ পেরিয়েছে'],
  inactive:['Inactive','নিষ্ক্রিয়'],allowed:['Allowed','অনুমোদিত'],approved:['Approved','অনুমোদিত'],rejected:['Rejected','প্রত্যাখ্যাত'],
};
export function named(key:string,fallback:string,language:Language) {return names[key]?.[language==='bn'?1:0]??fallback;}
const metricNames:Record<string,Copy>={
  staff:['Agency routing staff','এজেন্সি রাউটিং কর্মী'],tasks:['Assigned inquiry follow-ups','নির্ধারিত ইনকোয়ারি ফলো-আপ'],
  audit:['Agency audit events','এজেন্সির অডিট ইভেন্ট'],passport:['Passport records','পাসপোর্ট রেকর্ড'],
  documents:['Passport scan status','পাসপোর্ট স্ক্যানের অবস্থা'],financeReport:['Approved receipt amount','অনুমোদিত রসিদের মোট'],
  conversations:['Recent assigned Meta messages','অর্পিত সাম্প্রতিক মেটা বার্তা'],notifications:['Recent outbound Meta messages','সাম্প্রতিক বহির্গামী মেটা বার্তা'],
};
export function metricName(key:string,fallback:string,language:Language) {
  return metricNames[key]?.[language==='bn'?1:0]??named(key,fallback,language);
}
export function statusName(status:string,language:Language) {return statuses[status.toLowerCase()]?.[language==='bn'?1:0]??status;}
export function recordLabel(value:string,language:Language) {
  if (language==='bn')return value;
  const fixed:Record<string,string>={'ইনকোয়ারি রাউটিং অনুমোদন':'Inquiry routing approval','ইনকোয়ারি গ্রহণ':'Receive inquiries',
    'রাউটিং সংযোগ যাচাই':'Routing connection verification','রিক্রুটিং':'Recruiting','ট্রাভেল':'Travel'};
  if(fixed[value])return fixed[value];
  const workload=/^নির্ধারিত ফলো-আপ (\d+) · সময় পেরিয়েছে (\d+) · সম্পন্ন ইনকোয়ারি (\d+)$/.exec(value);
  if(workload)return 'Assigned follow-ups '+workload[1]+' · Overdue '+workload[2]+' · Completed inquiries '+workload[3];
  if(value.startsWith('রসিদে নথিভুক্ত '))return value.replace('রসিদে নথিভুক্ত ','Recorded on receipt ');
  if(/^(WhatsApp|Messenger) · ইনকোয়ারি #/.test(value))return value.replace('ইনকোয়ারি','Inquiry');
  if(value.startsWith('রিক্রুটিং · ')||value.startsWith('ট্রাভেল · '))return value.replace('রিক্রুটিং','Recruiting').replace('ট্রাভেল','Travel');
  const match=/^(রেকর্ড|লিড|ইনকোয়ারি|ইন্টারভিউ|ফলো-আপ|রসিদ|রাউটিং কর্মী) (#?[0-9].*)$/.exec(value);
  const labels:Record<string,string>={'রেকর্ড':'Record','লিড':'Lead','ইনকোয়ারি':'Inquiry','ইন্টারভিউ':'Interview','ফলো-আপ':'Follow-up','রসিদ':'Receipt','রাউটিং কর্মী':'Routing staff'};
  return match?labels[match[1]]+' '+match[2]:value;
}
export function localDate(value:string,language:Language) {
  return new Date(value).toLocaleString(language==='bn'?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'});
}
