import type {CompanyId} from '@/lib/companies/catalog';
export type Copy={bn:string;en:string};
export type StaffDestination='today'|'calls'|'leads'|'passports'|'workflow'|'chat'|'group'|'inbox'|'followups'|'services'|'tools'|'profile'|'commissions';
export type StaffFilter='all'|'today'|'overdue'|'new';
export type StaffState='todo'|'waiting'|'done'|'unknown';
export type StaffConversation={channel:'whatsapp'|'messenger'|'website';owner:string;aiState:'paused'|'active'|'unknown';messages:Array<{id:string;from:'customer'|'staff';body:Copy;at:string}>};
export type StaffTask={id:string;reference:string;kind:'lead'|'passport'|'appointment';title:Copy;customer:string;phone?:string;country?:string;state:StaffState;status:string;owner:string;dueDate:string|null;dueTime?:string;description:Copy;destination:StaffDestination;recordId?:string;service?:Copy;conversation?:StaffConversation;documents:Array<{id:string;label:Copy;state:Copy}>;activity:Array<{id:string;label:Copy;at:string|null}>};
export type StaffMessage={id:string;channel:'whatsapp'|'messenger'|'website';sender:string;body:Copy;at:string;unread:boolean};
export type StaffMetric={id:string;label:Copy;note:Copy;value:number|null;tone:'primary'|'waiting'|'done'};
export type StaffSnapshot={company:CompanyId;checkedAt:string;scope:Copy;metrics:StaffMetric[];tasks:StaffTask[];total:number|null;page:number;pageSize:number;inbox:{unread:number|null;groupUnread:number|null;items:StaffMessage[]}};
export const staffStates:Record<StaffState,Copy>={todo:{bn:'করণীয়',en:'To do'},waiting:{bn:'পরবর্তী যোগাযোগ',en:'Follow up'},done:{bn:'যাচাইকৃত',en:'Verified'},unknown:{bn:'অবস্থা দেখুন',en:'Review status'}};

export type StaffOrder='source'|'due'|'customer';
/** This is a display order for the loaded, authorized page, never a new data scope. */
export function orderStaffTasks(tasks:StaffTask[],order:StaffOrder):StaffTask[]{
 if(order==='source')return tasks;
 const dueKey=(task:StaffTask)=>task.dueDate?`${task.dueDate.slice(0,10)} ${task.dueTime??'23:59'}`:'9999-12-31';
 return [...tasks].sort((a,b)=>order==='customer'?a.customer.localeCompare(b.customer):dueKey(a).localeCompare(dueKey(b)));
}
