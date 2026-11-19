import {companies} from '@/lib/master-dashboard/companies';
import {isMasterSnapshot} from './control-center';
import {combinedMetrics,type MasterSnapshot} from './model';
export function portfolioCsv(data:MasterSnapshot):string|null {
 if(!isMasterSnapshot(data)||!combinedMetrics(data.companies))return null;
 const rows:(string|number)[][]=[['Company','License','Data status','Lead records','New leads','Passport records','Staff records','Conversations','Follow-ups today','Overdue follow-ups','Checked at']];
 for(const c of data.companies){const m=c.metrics;rows.push([companies[c.id].name,companies[c.id].license,c.status,m?.leads??'',m?.newLeads??'',m?.passports??'',m?.staff??'',m?.conversations??'',m?.followupsToday??'',m?.followupsOverdue??'',c.checkedAt]);}
 return '\uFEFF'+rows.map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
}
