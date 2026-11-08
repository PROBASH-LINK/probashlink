import type {CompanyId} from '@/lib/companies/catalog';

export type Copy={bn:string;en:string};
export type OperationsSection='today'|'processing'|'channels'|'automation'|'tools'|'reports';
export type OperationDestination='home'|'company'|'passports'|'workflow'|'medical'|'takamol'|'bmet'|'services'|'inbox'|'followups'|'tools'|'fit-card'|'tracking'|'reports';
export type OperationState='attention'|'waiting'|'active'|'done'|'unknown'|'danger';
export type OperationTask={id:string;kind:'case'|'summary';title:Copy;reference:string;category:'documents'|'medical'|'takamol'|'bmet'|'followup'|'processing';state:OperationState;owner?:string;due?:string;description:Copy;steps:Copy[];destination:OperationDestination;count?:number};
export type OperationChannel={
 id:'whatsapp'|'messenger'|'website';name:Copy;state:OperationState;status:Copy;detail:Copy;count:number|null;
 /** Present only when a source supplies a specific review record. */
 review?:{title:Copy;reference:string;at?:string;instruction:Copy};
 /** Undefined means this overview has no verified automation or send-permission state. */
 aiPaused?:boolean;humanReplyAvailable?:boolean;
};
export type OperationMetric={id:string;label:Copy;note:Copy;value:number|null;tone:'amber'|'danger'|'success'|'neutral'};
export type OperationsSnapshot={company:CompanyId;checkedAt:string;scope:Copy;queueNote:Copy;metrics:OperationMetric[];tasks:OperationTask[];channels:OperationChannel[]};

export function operationsSection(value:string|null):OperationsSection{
 return ['today','processing','channels','automation','tools','reports'].includes(value??'')?value as OperationsSection:'today';
}
export function filterOperations(tasks:OperationTask[],query:string,state:string):OperationTask[]{
 const needle=query.trim().toLocaleLowerCase();
 return tasks.filter(task=>(state==='all'||task.state===state)&&(!needle||[task.title.bn,task.title.en,task.reference,task.owner,task.category].filter(Boolean).join(' ').toLocaleLowerCase().includes(needle)));
}
export const stateLabels:Record<OperationState,Copy>={attention:{bn:'দেখা প্রয়োজন',en:'Needs attention'},waiting:{bn:'অপেক্ষায়',en:'Waiting'},active:{bn:'কাজ চলছে',en:'In progress'},done:{bn:'সম্পন্ন',en:'Completed'},unknown:{bn:'তথ্য নেই',en:'Not available'},danger:{bn:'যাচাই প্রয়োজন',en:'Needs review'}};

export type OperationsOrder='source'|'priority';
/** Sort only the supplied authorized queue. Unknown states stay visible. */
export function arrangeOperations(tasks:OperationTask[],category:string,order:OperationsOrder):OperationTask[]{
 const rows=tasks.filter(task=>category==='all'||task.category===category);
 if(order==='source')return rows;
 const rank:Record<OperationState,number>={danger:0,attention:1,waiting:2,active:3,unknown:4,done:5};
 return [...rows].sort((a,b)=>rank[a.state]-rank[b.state]);
}
