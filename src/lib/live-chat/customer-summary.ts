import type {CustomerContext} from './workspace';
export function customerSummary(contact:{lead_id?:number|null;assigned_staff?:string|null;last_message_at?:string|null}, data:CustomerContext|null) {
 const work=data?.work;
 return {
  leadId:data?.lead?.id??contact.lead_id??null,
  owner:contact.assigned_staff||data?.lead?.assigned_to||'Unassigned',
  status:data?.lead?.status||(work&&work.version>0?work.stage:null),
  // A message timestamp is activity, never proof that a phone call connected.
  lastActivity:contact.last_message_at||null,
  nextTask:work&&work.version>0&&work.followup_at?work.followup_at:data?.lead?.next_followup_date||null,
 };
}
export function customerDate(value:string|null|undefined,dateOnly=false) {
 if(!value)return 'Not recorded';
 const d=new Date(/^\d{4}-\d{2}-\d{2}$/.test(value)?`${value}T00:00:00+06:00`:value);
 if(Number.isNaN(d.getTime()))return 'Not recorded';
 return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',year:'numeric',...(!dateOnly&&!/^\d{4}-\d{2}-\d{2}$/.test(value)?{hour:'2-digit',minute:'2-digit'}:{})}).format(d);
}
