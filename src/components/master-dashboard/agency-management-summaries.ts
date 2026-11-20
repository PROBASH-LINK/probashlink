import {isCompanyScope,type CompanyScope,type Language} from '@/lib/master-dashboard/control-center';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {sectionSummary} from '@/lib/master-dashboard/section-model';
import type {CommunicationObservation} from './AgencyCommunicationObservation';

type Section='access'|'database'|'channel'|'sla'|'topics'|'logs'|'advanced';
export type ManagementSummaries=Partial<Record<Section,string>>;
type Source={
  workspace:CompanyScope;reportScope?:string;language:Language;snapshot:MasterSnapshot|null;
  observation:CommunicationObservation|null;registry:readonly {id:string;receiving:boolean|null}[]|null;
};

/** Read only the snapshots already authorized and loaded for this dashboard. */
export function managementSummaries({workspace,reportScope=workspace,language,snapshot,observation,registry}:Source):ManagementSummaries {
  const result:ManagementSummaries={};
  const bn=language==='bn',t=(b:string,e:string)=>bn?b:e;
  const number=new Intl.NumberFormat(bn?'bn-BD':'en-GB');
  const counted=(b:string,e:string,n:number)=>t(b,e)+' · '+number.format(n);
  const overview=sectionSummary(snapshot,workspace);
  if(snapshot) {
    const coverage=number.format(overview.available)+'/'+number.format(overview.expected);
    result.database=t('রেকর্ড পাওয়া গেছে','Agencies reporting')+' · '+coverage;
    if(overview.total) result.access=counted('ওয়ার্কস্পেসে স্টাফ রেকর্ড','Workspace staff records',overview.total.staff)
      +(overview.complete?'':' · '+coverage+' '+t('এজেন্সি','agencies'));
  }
  if(workspace!=='all'&&workspace!==reportScope) return result;
  const reports=reportScope===workspace?overview:isCompanyScope(reportScope)?sectionSummary(snapshot,reportScope):null;
  if(reports?.complete&&reports.total) result.sla=counted('সময়সীমা পার হওয়া ফলো-আপ','Overdue follow-ups',reports.total.followupsOverdue);

  const observed=observation?.scope===reportScope?observation:null;
  if(observed) {
    const counts=[];
    if(observed.inquiries!=null) counts.push(number.format(observed.inquiries)+' '+t('অনুসন্ধান','inquiries'));
    if(observed.active!=null) counts.push(number.format(observed.active)+' '+t('খোলা কথোপকথন','open conversations'));
    if(counts.length) result.channel=counts.join(' · ');
    if(observed.unassigned!=null) result.topics=counted('স্টাফ বরাদ্দের অপেক্ষায়','Awaiting staff assignment',observed.unassigned);
    const receipt=Object.values(observed.receipts).filter((v):v is string=>v!==null).map(Date.parse).filter(Number.isFinite);
    if(receipt.length) {
      const time=new Intl.DateTimeFormat(bn?'bn-BD':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dhaka'}).format(Math.max(...receipt));
      result.logs=t('সর্বশেষ চ্যানেলের রসিদ','Latest channel receipt')+' · '+time+' '+t('ঢাকা','Dhaka');
    }
  } else if(observation?.scope==='all') {
    const agency=observation.agencies.get(reportScope);
    if(agency?.assigned!=null) result.channel=counted('এজেন্সিতে বরাদ্দ অনুসন্ধান','Inquiries routed to agency',agency.assigned);
    if(agency?.roster!=null) result.topics=counted('রাউটিং রোস্টারে স্টাফ','Staff on routing roster',agency.roster);
  }
  if(!result.logs&&observation?.controls.agentEnabled!=null)
    result.logs=t('কেন্দ্রীয় AI কনফিগারেশন','Central AI configuration')+' · '+(observation.controls.agentEnabled?'ON':'OFF');
  const agencies=registry?.filter(a=>reportScope==='all'||a.id===reportScope);
  if(agencies?.length&&agencies.every(a=>a.receiving!==null)) {
    result.advanced=t('নতুন লিড চালু','New Leads ON')+' · '+number.format(agencies.filter(a=>a.receiving).length)+'/'+number.format(agencies.length)+' '+t('এজেন্সি','agencies');
  }
  return result;
}
