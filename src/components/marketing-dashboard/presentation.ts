import {isPermissionKey,rolePermissionCeilings} from '@/lib/access-control/registry';
import {isRecordSection,marketingAssignmentBinding,type MarketingAssignment,type MarketingSection,type MarketingWorkspace} from '@/lib/marketing-dashboard/contract';
import type {Language,Copy} from '@/components/central-dashboard/central-ui';
import {statusName,recordLabel} from '@/components/agency-dashboard/presentation';

export const headings:Record<MarketingSection,Copy>={
  overview:['Overview','সারসংক্ষেপ'],leads:['Leads','লিড'],adLeads:['Meta Lead Ads submissions','মেটা লিড বিজ্ঞাপনের জমা ফর্ম'],inquiries:['Inquiries','ইনকোয়ারি'],campaigns:['Campaigns','ক্যাম্পেইন'],
  inbox:['Official Meta inbox','অফিশিয়াল মেটা ইনবক্স'],tasks:['Follow-up tasks','ফলো-আপের কাজ'],
  reports:['Marketing reports','মার্কেটিং রিপোর্ট'],activity:['My activity','আমার কার্যক্রম'],
};
export const copy=(language:Language,words:Copy)=>words[language==='bn'?1:0];
export type {RecordSection} from '@/lib/marketing-dashboard/contract';
import type {RecordSection} from '@/lib/marketing-dashboard/contract';
export const hasDetail=isRecordSection;
export const detailLabels:Record<RecordSection,Copy>={leads:['View lead','লিড দেখুন'],adLeads:['View submission','জমা ফর্ম দেখুন'],inquiries:['View inquiry','ইনকোয়ারি দেখুন'],tasks:['View task','কাজ দেখুন']};
const statuses:Record<string,Copy>={
  new:['New','নতুন'],interested:['Interested','আগ্রহী'],follow_up:['Follow up','ফলো-আপ'],in_discussion:['In discussion','আলোচনাধীন'],
  talked_successfully:['Talked successfully','কথা হয়েছে'],will_visit_office:['Will visit office','অফিসে আসবেন'],
  qualified:['Qualified','যোগ্য'],converted:['Converted','রূপান্তরিত'],lost:['Lost','হারানো'],not_interested:['Not interested','আগ্রহী নন'],
  cancelled:['Cancelled','বাতিল'],no_answer:['No answer','সাড়া নেই'],self:['Me','আমি'],unknown:['Unknown','অজানা'],
  staff_active:['Human staff active','কর্মী দায়িত্বে'],awaiting_staff:['Awaiting staff','কর্মীর অপেক্ষায়'],stop_observed:['Opt-out observed','যোগাযোগ বন্ধের অনুরোধ পাওয়া গেছে'],
  routing_enabled:['Routing enabled','রাউটিং চালু'],routing_disabled:['Routing disabled','রাউটিং বন্ধ'],edited:['Edited','সম্পাদিত'],removed:['Removed','অপসারিত'],
  website:['Website','ওয়েবসাইট'],facebook:['Facebook','ফেসবুক'],referral:['Referral','রেফারেল'],lead_ads:['Meta Lead Ads','মেটা লিড বিজ্ঞাপন'],
  in_progress:['In progress','চলমান'],waiting_customer:['Waiting for customer','গ্রাহকের অপেক্ষায়'],completed:['Completed','সম্পন্ন'],
  submitted:['Submitted','জমা হয়েছে'],manual:['Manual entry','হাতে নথিভুক্ত'],other:['Other','অন্যান্য'],today:['Due today','আজকের কাজ'],overdue:['Overdue','মেয়াদ পেরিয়েছে'],
  closed:['Closed','বন্ধ'],whatsapp:['WhatsApp','হোয়াটসঅ্যাপ'],messenger:['Messenger','মেসেঞ্জার'],facebook_comment:['Facebook Page comment','ফেসবুক পেজের মন্তব্য'],
  campaign_routing:['Campaign routing','ক্যাম্পেইন রাউটিং'],inbound:['Inbound','আগত'],outbound:['Outbound','বহির্গামী'],observed:['Observed','পর্যবেক্ষিত'],available:['Available','যাচাইকৃত'],
};
export const statusKey=(value:string)=>value.trim().toLowerCase().replace(/[ -]+/g,'_');
export function filterCode(value:string){
  const v=value.trim();
  return Object.entries(statuses).find(([,labels])=>labels.some(label=>label===v))?.[0]??statusKey(v);
}
export function labelStatus(value:string,language:Language){const key=statusKey(value);
  return statuses[key]?copy(language,statuses[key]):statusName(value,language);}
const eventNames:Record<string,Copy>={
  'official.whatsapp.reply_requested':['WhatsApp reply requested','হোয়াটসঅ্যাপে উত্তরের অনুরোধ করা হয়েছে'],
  'official.messenger.reply_requested':['Messenger reply requested','মেসেঞ্জারে উত্তরের অনুরোধ করা হয়েছে'],
  'lead.status.changed':['Lead status changed','লিডের অবস্থা পরিবর্তিত হয়েছে'],
  'lead.followup.changed':['Lead follow-up changed','লিডের ফলো-আপ পরিবর্তিত হয়েছে'],
  inquiry_work_updated:['Inquiry updated','ইনকোয়ারি হালনাগাদ হয়েছে'],inquiry_completed:['Inquiry completed','ইনকোয়ারি সম্পন্ন হয়েছে'],
  followup_scheduled:['Follow-up scheduled','ফলো-আপ নির্ধারিত হয়েছে'],followup_cleared:['Follow-up cleared','ফলো-আপের তারিখ সরানো হয়েছে'],
  assigned:['Assigned','বরাদ্দ করা হয়েছে'],reassigned:['Reassigned','পুনর্বণ্টন করা হয়েছে'],
};
export function eventLabel(value:string,language:Language){return eventNames[value]?copy(language,eventNames[value]):labelRecord(value,language);}
export function labelRecord(value:string,language:Language){
  if(language==='bn'){
    const match=/^(Lead Ads|Lead|Task|Inquiry) #(\d+)$/.exec(value);
    const prefix:Record<string,string>={'Lead Ads':'লিড বিজ্ঞাপনের ফর্ম',Lead:'লিড',Task:'কাজ',Inquiry:'ইনকোয়ারি'};
    if(match)return prefix[match[1]]+' #'+match[2];
  }
  if(language==='en'){
    const match=/^(কাজ|ক্যাম্পেইন|বার্তা|যোগাযোগ)\s+#?\s*(\d+)$/.exec(value);
    if(match)return ({'কাজ':'Task','ক্যাম্পেইন':'Campaign','বার্তা':'Message','যোগাযোগ':'Contact'} as Record<string,string>)[match[1]]+' #'+match[2];
  }
  return recordLabel(value,language);
}
const metrics:Record<string,Copy>={
  ...headings,crmActivity:['My CRM lead activity','আমার সিআরএম লিডের কার্যক্রম'],workActivity:['My inquiry and task activity','আমার ইনকোয়ারি ও কাজের কার্যক্রম'],
  communicationActivity:['My communication activity','আমার যোগাযোগের কার্যক্রম'],assignedLeads:['Assigned leads','অর্পিত লিড'],newLeads:['New leads','নতুন লিড'],pendingInquiries:['Pending inquiries','অপেক্ষমাণ ইনকোয়ারি'],
  leads:['Accessible CRM leads','প্রবেশযোগ্য সিআরএম লিড'],adLeads:['Meta Lead Ads submissions','মেটা লিড বিজ্ঞাপনের জমা ফর্ম'],
  assignedStaff:['Assigned staff','দায়িত্বপ্রাপ্ত কর্মী'],responseMinutes:['Response time (minutes)','সাড়া দেওয়ার সময় (মিনিট)'],
  today:['Follow-ups due today','আজকের ফলো-আপ'],completedTasks:['Completed tasks','সম্পন্ন কাজ'],awaitingReply:['Awaiting reply','উত্তরের অপেক্ষায়'],
  convertedLeads:['Converted CRM leads','রূপান্তরিত সিআরএম লিড'],campaignAssignedInquiries:['Campaign-attributed inquiries','ক্যাম্পেইনের সঙ্গে যুক্ত ইনকোয়ারি'],
  whatsappMessages:['WhatsApp messages','হোয়াটসঅ্যাপ বার্তা'],messengerMessages:['Messenger messages','মেসেঞ্জার বার্তা'],facebookComments:['Facebook Page comments','ফেসবুক পেজের মন্তব্য'],
  followupsDueToday:['Follow-ups due today','আজকের ফলো-আপ'],overdue:['Overdue follow-ups','মেয়াদ পেরোনো ফলো-আপ'],
};
export function metricLabel(key:string,label:string,language:Language){
  if(metrics[key])return copy(language,metrics[key]);
  if(key.startsWith('leadStatus_'))return copy(language,['CRM lead status','সিআরএম লিডের অবস্থা'])+' · '+labelStatus(key.slice(11).replace(/_/g,' '),language);
  if(key.startsWith('leadSource_'))return copy(language,['CRM lead source','সিআরএম লিডের উৎস'])+' · '+labelStatus(key.slice(11).replace(/_/g,' '),language);
  return labelRecord(label,language);
}
export function readContext(input:unknown):{userId:string;assignments:MarketingAssignment[]}|null{
  if(!input||typeof input!=='object'||!('userId' in input)||typeof input.userId!=='string'||!input.userId||
    !('asOf' in input)||typeof input.asOf!=='string'||!Number.isFinite(Date.parse(input.asOf))||
    !('assignments' in input)||!Array.isArray(input.assignments))return null;
  const seen=new Set<string>();
  for(const a of input.assignments){
    if(!a||a.role!=='marketing_staff'||typeof a.agencyId!=='string'||!a.agencyId.trim()||seen.has(a.agencyId)||
      typeof a.name!=='string'||!a.name.trim()||!Array.isArray(a.permissions)||new Set(a.permissions).size!==a.permissions.length||!a.permissions.includes('marketing.dashboard.view')||
      !a.permissions.every((key:unknown)=>isPermissionKey(key)&&rolePermissionCeilings.marketing_staff.includes(key)))return null;
    seen.add(a.agencyId);
  }
  if(!('binding' in input)||input.binding!==marketingAssignmentBinding(input.assignments))return null;
  return {userId:input.userId,assignments:input.assignments};
}
export type Filter={q:string;status:string;page:number};
export const firstPage:Filter={q:'',status:'',page:0};
export function queryUrl(agencyId:string,section:MarketingSection,filter:Filter){
  const p=new URLSearchParams({agency:agencyId,section,page:String(filter.page)});
  if(filter.q)p.set('q',filter.q);
  if(filter.status)p.set('status',filter.status);
  return '/api/marketing-dashboard/workspace?'+p;
}
export function readWorkspace(input:unknown,userId:string,assignment:MarketingAssignment,section:MarketingSection,page:number):MarketingWorkspace|null{
  if(!input||typeof input!=='object')return null;
  const w=input as MarketingWorkspace;
  if(w.userId!==userId||w.role!=='marketing_staff'||w.agencyId!==assignment.agencyId||w.section!==section||w.page!==page||
    !Array.isArray(w.rows)||!Array.isArray(w.metrics)||typeof w.hasMore!=='boolean'||
    !Number.isFinite(Date.parse(w.asOf))||!['available','empty','unavailable','denied'].includes(w.state))return null;
  if(section==='inbox'){
    const channels={whatsapp:'whatsapp.view',messenger:'messenger.view',facebook_comment:'facebook.comment.view'} as const;
    if(w.rows.some(r=>!r.source||!Object.hasOwn(channels,r.source)||!assignment.permissions.includes(channels[r.source as keyof typeof channels])))return null;
  }
  return w;
}
