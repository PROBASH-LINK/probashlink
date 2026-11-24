import type {TargetRole} from '@/lib/access-control/registry';
import type {Language,Copy} from '@/components/central-dashboard/central-ui';

export type AuditChoice={role:TargetRole;agencyId:string|null};
export type Filter={from:string;to:string;staff:string;actorRole:string;module:string;action:string;outcome:string;q:string};
export type Cursor={at:string;id:string};
export const text=(l:Language,c:Copy)=>c[l==='bn'?1:0];
export const roleLabels:Record<TargetRole,Copy>={
  master_admin:['Master Admin','মাস্টার অ্যাডমিন'],central_admin:['Central Admin','সেন্ট্রাল অ্যাডমিন'],agency_admin:['Agency Admin','এজেন্সি অ্যাডমিন'],
  finance_staff:['Finance Staff','ফাইন্যান্স কর্মী'],operations_staff:['Operations Staff','অপারেশনস কর্মী'],team_leader:['Team Leader','টিম লিডার'],marketing_staff:['Marketing Staff','মার্কেটিং কর্মী'],
};
const names:Record<string,Copy>={
  marketplace_registration:['Marketplace registration','মার্কেটপ্লেস নিবন্ধন'], 'agency.registered':['Agency registered','এজেন্সি নিবন্ধিত'],
  access_journal:['Access journal','প্রবেশাধিকারের ইতিহাস'],agency_lifecycle:['Agency status history','এজেন্সির অবস্থার ইতিহাস'],staff_invitations:['Staff invitations','কর্মীদের আমন্ত্রণ'],
  staff_receipts:['Staff receipt journal','কর্মীর রসিদের ইতিহাস'],marketing_leads:['Lead activity journal','লিডের কার্যক্রম'],routing_history:['Inquiry routing history','ইনকোয়ারি বণ্টনের ইতিহাস'],
  operations_journal:['Operations history','অপারেশনের ইতিহাস'],official_requests:['Official reply requests','অফিশিয়াল উত্তরের অনুরোধ'],official_acknowledgements:['Provider acknowledgements','সেবাদাতার স্বীকৃতি'],
  official_delivery:['Provider delivery records','সেবাদাতার ডেলিভারি রেকর্ড'],official_preferences:['Contact preference changes','যোগাযোগের পছন্দ পরিবর্তন'],official_comments:['Page comments','পেজের মন্তব্য'],internal_notices:['Internal notifications','অভ্যন্তরীণ বিজ্ঞপ্তি'],
  document_access:['Document access','নথিতে প্রবেশ'],passport_actions:['Passport actions','পাসপোর্টের কার্যক্রম'],interview_decisions:['Interview decisions','সাক্ষাৎকারের সিদ্ধান্ত'],iqama_actions:['Iqama actions','ইকামার কার্যক্রম'],
  campaign_changes:['Campaign changes','ক্যাম্পেইন পরিবর্তন'],independent_payment_decisions:['Independent payment decisions','স্বতন্ত্র পেমেন্ট সিদ্ধান্ত'],
  'permission.changed':['Permission changed','অনুমতি পরিবর্তন'], 'permissions.changed':['Permissions changed','অনুমতি পরিবর্তন হয়েছে'], 'access.denied':['Access denied','প্রবেশাধিকার প্রত্যাখ্যাত'], 'grant.denied':['Grant denied','অনুমতি প্রদান প্রত্যাখ্যাত'],
  'role.assigned':['Role assigned','ভূমিকা অর্পণ'], 'role.suspended':['Role suspended','ভূমিকা স্থগিত'], 'role.revoked':['Role revoked','ভূমিকা প্রত্যাহার'],
  'agency.assigned':['Agency assigned','এজেন্সি অর্পণ'], 'agency.revoked':['Agency assignment revoked','এজেন্সি বরাদ্দ প্রত্যাহার'], 'agency.suspended':['Agency assignment suspended','এজেন্সি বরাদ্দ স্থগিত'], 'agency.expired':['Agency assignment expired','এজেন্সি বরাদ্দের মেয়াদ শেষ'],
  'audit.exported':['Audit exported','অডিট রপ্তানি'], 'export.generated':['Export generated','রপ্তানি তৈরি হয়েছে'], 'approval.approved':['Approval recorded','অনুমোদন নথিভুক্ত'], 'approval.rejected':['Rejection recorded','প্রত্যাখ্যান নথিভুক্ত'],
  'platform_master.assigned':['Master role granted','মাস্টার ভূমিকা প্রদান'], 'platform_master.revoked':['Master role revoked','মাস্টার ভূমিকা প্রত্যাহার'], 'platform_master.suspended':['Master role suspended','মাস্টার ভূমিকা স্থগিত'],
  'agency_access.activated':['Agency activated','এজেন্সি সক্রিয়'], 'agency_access.suspended':['Agency suspended','এজেন্সি স্থগিত'], 'initial.decision':['Initial decision','প্রাথমিক সিদ্ধান্ত'], 'state.changed':['State changed','অবস্থা পরিবর্তন'],
  'invitation.issued':['Invitation issued','আমন্ত্রণ প্রদান'], 'invitation.accepted':['Invitation accepted','আমন্ত্রণ গৃহীত'], 'invitation.declined':['Invitation declined','আমন্ত্রণ প্রত্যাখ্যাত'], 'invitation.fulfilled':['Invitation finalized','আমন্ত্রণ চূড়ান্ত'],
  'receipt.posted':['Receipt posted','রসিদ নথিভুক্ত'], 'partial.payment.posted':['Partial payment posted','আংশিক পরিশোধ নথিভুক্ত'],
  'lead.status.changed':['Lead status changed','লিডের অবস্থা পরিবর্তন'], 'lead.followup.changed':['Lead follow-up changed','লিডের ফলোআপ পরিবর্তন'], 'lead.note.changed':['Lead note changed','লিডের নোট পরিবর্তন'],
  'routing.assign':['Assignment','কাজ অর্পণ'], 'routing.assigned':['Inquiry assigned','ইনকোয়ারি অর্পণ'], 'routing.reassigned':['Inquiry reassigned','ইনকোয়ারি পুনরায় অর্পণ'], 'routing.inquiry_work_updated':['Inquiry work updated','ইনকোয়ারির কাজ হালনাগাদ'],
  'routing.inquiry_completed':['Inquiry completed','ইনকোয়ারি সম্পন্ন'], 'routing.followup_scheduled':['Follow-up scheduled','ফলোআপ নির্ধারিত'], 'routing.followup_cleared':['Follow-up cleared','ফলোআপ সরানো হয়েছে'],
  'routing.human_assistance_requested':['Staff assistance requested','কর্মীর সহায়তা চাওয়া হয়েছে'], 'routing.staff_took_over':['Staff took over conversation','কর্মী কথোপকথনের দায়িত্ব নিয়েছেন'], 'routing.official_whatsapp_staff_takeover':['Staff took over WhatsApp thread','কর্মী হোয়াটসঅ্যাপ কথোপকথনের দায়িত্ব নিয়েছেন'],
  'medical.workflow.updated':['Medical workflow updated','মেডিকেলের অগ্রগতি হালনাগাদ'], 'visa.workflow.updated':['Visa workflow updated','ভিসার অগ্রগতি হালনাগাদ'], 'bmet.workflow.updated':['BMET workflow updated','বিএমইটির অগ্রগতি হালনাগাদ'], 'flight.workflow.updated':['Flight workflow updated','ফ্লাইটের অগ্রগতি হালনাগাদ'],
  'reply.requested':['Reply requested','উত্তর দেওয়ার অনুরোধ'], 'reply.accepted':['Provider accepted the reply','সেবাদাতা উত্তর গ্রহণ করেছে'], 'reply.delivered':['Reply delivered','উত্তর পৌঁছেছে'], 'reply.read':['Reply read','উত্তর পড়া হয়েছে'], 'reply.failed':['Reply failed','উত্তর পাঠাতে ব্যর্থ'],
  'contact.opted_out':['Contact opted out','যোগাযোগে অসম্মতি'], 'contact.opted_in':['Contact opted in','যোগাযোগে সম্মতি'], 'comment.reply.requested':['Comment reply requested','মন্তব্যের উত্তরের অনুরোধ'], 'notice.opened':['Internal notice opened','অভ্যন্তরীণ বিজ্ঞপ্তি খোলা হয়েছে'],

  available:['Available','যাচাইকৃত'],empty:['Verified empty','যাচাইকৃত শূন্য'],verified_empty:['Verified empty','যাচাইকৃত শূন্য'],
  partial:['Partial coverage','আংশিক তথ্য'],partial_coverage:['Partial coverage','আংশিক তথ্য'],denied:['Access denied','প্রবেশাধিকার নেই'],
  unavailable:['Source unavailable','তথ্যসূত্র অনুপলব্ধ'],source_unavailable:['Source unavailable','তথ্যসূত্র অনুপলব্ধ'],unknown:['Unknown','অজানা'],
  human:['Human','ব্যক্তি'],system:['System automation','স্বয়ংক্রিয় ব্যবস্থা'],automation:['System automation','স্বয়ংক্রিয় ব্যবস্থা'],
  provider:['Provider','সেবাদাতা'],imported:['Historical import','আগের আমদানি করা তথ্য'],historical_import:['Historical import','আগের আমদানি করা তথ্য'],
  failure:['Failed','ব্যর্থ'],exports:['Exports','রপ্তানি'],leads:['Leads','লিড'],inquiries:['Inquiries','ইনকোয়ারি'],medical:['Medical','মেডিকেল'],
  flight:['Flight','ফ্লাইট'],whatsapp:['WhatsApp','হোয়াটসঅ্যাপ'],messenger:['Messenger','মেসেঞ্জার'],facebook:['Facebook','ফেসবুক'],
  passports:['Passports','পাসপোর্ট'],interviews:['Interviews','সাক্ষাৎকার'],visa:['Visa','ভিসা'],bmet:['BMET','বিএমইটি'],iqama:['Iqama','ইকামা'],campaigns:['Campaigns','ক্যাম্পেইন'],notifications:['Notifications','বিজ্ঞপ্তি'],
  success:['Succeeded','সফল'],succeeded:['Succeeded','সফল'],failed:['Failed','ব্যর্থ'],allowed:['Allowed','অনুমোদিত'],recorded:['Recorded','নথিভুক্ত'],
  rejected:['Rejected','প্রত্যাখ্যাত'],approved:['Approved','অনুমোদিত'],accepted:['Accepted','গৃহীত'],delivered:['Delivered','পৌঁছেছে'],
  requested:['Requested','অনুরোধ করা হয়েছে'],pending:['Pending','অপেক্ষমাণ'],blocked:['Blocked','বাধাপ্রাপ্ত'],unconfirmed:['Unconfirmed','অনিশ্চিত'],
  security:['Security','নিরাপত্তা'],agency:['Agency administration','এজেন্সি প্রশাসন'],access:['Access control','প্রবেশাধিকার'],staff:['Staff','কর্মী'],
  recruitment:['Recruitment','রিক্রুটিং'],finance:['Finance','ফাইন্যান্স'],workflow:['Workflow','কাজের অগ্রগতি'],marketing:['Marketing','মার্কেটিং'],
  document:['Documents','নথিপত্র'],documents:['Documents','নথিপত্র'],communication:['Communication','যোগাযোগ'],communications:['Communications','যোগাযোগ'],
  inquiry:['Inquiries','ইনকোয়ারি'],tasks:['Tasks','কাজ'],audit:['Audit','অডিট'],permissions:['Permissions','অনুমতি'],processing:['Processing','প্রক্রিয়াকরণ'],
  total:['Recorded events','নথিভুক্ত ঘটনা'],today:['Today in Dhaka','আজ ঢাকায়'],succeeded_count:['Successful actions','সফল কাজ'],failed_count:['Recorded failures','নথিভুক্ত ব্যর্থতা'],
  permissionChanges:['Permission changes','অনুমতির পরিবর্তন'],revocations:['Access revocations','প্রত্যাহৃত প্রবেশাধিকার'],approvals:['Approvals','অনুমোদন'],
  rejections:['Rejections','প্রত্যাখ্যান'],workflowChanges:['Workflow changes','কাজের অগ্রগতির পরিবর্তন'],securityEvents:['Security events','নিরাপত্তা ঘটনা'],
};
export const metricKeys=['total','today','succeeded','failed','permissionChanges','revocations','approvals','rejections','workflowChanges','securityEvents'] as const;
export function label(raw:string|null|undefined,language:Language):string{
  if(!raw)return text(language,['Not recorded','নথিভুক্ত নেই']);
  if(Object.hasOwn(roleLabels,raw))return text(language,roleLabels[raw as TargetRole]);
  if(Object.hasOwn(names,raw))return text(language,names[raw]);
  if(raw.startsWith('target.')&&Object.hasOwn(roleLabels,raw.slice(7)))return text(language,['Target role','লক্ষ্য ভূমিকা'])+' · '+label(raw.slice(7),language);
  return raw;
}
export function businessTime(value:string,language:Language){return new Date(value).toLocaleString(language==='bn'?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'});}
export const number=(v:number,l:Language)=>v.toLocaleString(l==='bn'?'bn-BD':'en-GB');
export function defaults(at=Date.now()):Filter{
  const dhaka=(n:number)=>new Date(n+21600000).toISOString().slice(0,10);
  return {from:dhaka(at-29*86400000),to:dhaka(at),staff:'',actorRole:'',module:'',action:'',outcome:'',q:''};
}
export function parameters(role:TargetRole,agency:string|null,f:Filter){
  const p=new URLSearchParams({role});if(agency)p.set('agency',agency);
  for(const [key,value] of Object.entries(f))if(value.trim())p.set(key,value.trim());
  return p;
}
