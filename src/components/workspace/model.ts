export const sections = [
  ['overview','Overview','সারসংক্ষেপ'],['command','AI Command Center','AI নিয়ন্ত্রণ'],
  ['organizations','Organizations','প্রতিষ্ঠান ও শাখা'],['whatsapp','WhatsApp','কথোপকথন'],
  ['leads','Leads','নতুন সম্ভাবনা'],['clients','Clients','ক্লায়েন্ট'],
  ['processing','Visa / Processing','ভিসা প্রসেসিং'],['staff','Staff','আমাদের টিম'],
  ['knowledge','AI Center','জ্ঞান ও সেবা'],['finance','Finance','আয় ও পাওনা'],
  ['reports','Reports','রিপোর্ট'],['health','System Health','সংযোগের অবস্থা'],
  ['settings','Settings','সেটিংস'],
] as const;
export type Section = typeof sections[number][0];
export type WorkspaceData = {
  state:'ready'|'not_configured'|'error'|'denied';
  checkedAt:string|null;
  metrics: {leads:number|null;clients:number|null;staff:number|null;conversations:number|null};
  finance: Array<{currency:'BDT'|'SAR';received:string;outstanding:string}>;
  activity:Array<{id:string;title:string;time:string}>;
};
export const unavailableData:WorkspaceData={state:'not_configured',checkedAt:null,metrics:{leads:null,clients:null,staff:null,conversations:null},finance:[],activity:[]};
