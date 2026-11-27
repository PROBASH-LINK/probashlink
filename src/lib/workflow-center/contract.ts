import type {TargetRole} from '@/lib/access-control/registry';

export const workflowViews=['tasks','mine','team','approvals','submitted','overdue','corrections','history','recipients','sources','reminders'] as const;
export const workflowModules=['internal','inquiry','lead','passport','medical','visa','bmet','flight','iqama','document','interview','receipt','finance'] as const;
export const workflowStatuses=['assigned','in_progress','awaiting_approval','verified','needs_correction','approved','rejected','completed','cancelled'] as const;
export const workflowActions=['create','reassign','accept','start','submit','correct','verify','approve','reject','complete','execute','cancel','withdraw','escalate'] as const;
export const workflowReasons=['workload','coverage','correction','incomplete','duplicate','withdrawn','other'] as const;
export const workflowTaskCodes=['follow_up','review','verify_documents','prepare_handover'] as const;
export const workflowPriorities=['low','normal','high','urgent'] as const;
export type WorkflowView=typeof workflowViews[number];
export type WorkflowModule=typeof workflowModules[number];
export type WorkflowStatus=typeof workflowStatuses[number];
export type WorkflowAction=typeof workflowActions[number];
export type WorkflowPriority=typeof workflowPriorities[number];
export type WorkflowState='available'|'empty'|'partial'|'denied'|'unavailable';
export type WorkflowReceipt={amount:string;accountId:string|null;accountRef:string};
export type WorkflowTask={
  id:string;agencyId:string;module:WorkflowModule;recordId:string|null;taskCode:string|null;status:WorkflowStatus;version:number;
  creatorId:string;assigneeId:string;assigneeRole:TargetRole;priority:WorkflowPriority;dueAt:string|null;
  submittedBy:string|null;verifiedBy:string|null;decidedBy:string|null;createdAt:string;updatedAt:string;
  actions:WorkflowAction[];sourceState:string;escalated:boolean;receipt:WorkflowReceipt|null;
};
export type WorkflowCommand={
  action:WorkflowAction;requestId:string;confirmed:true;id?:string;version?:number;
  module?:WorkflowModule;recordId?:string|null;sourceRevision?:string;taskCode?:string;assigneeId?:string;assigneeRole?:TargetRole;
  priority?:WorkflowPriority;dueAt?:string|null;reason?:string;receipt?:{amount:string;accountId:string;revision:string};
};
export type WorkflowSource={id:string;module:WorkflowModule;label:string;state:string;revision:string};
export type WorkflowRecipient={id:string;userId:string;role:TargetRole;agencyId:string;label:string;workload:{open:number;overdue:number;completed:number}};
export type WorkflowHistory={id:string;taskId:string;module:WorkflowModule;agencyId:string;actorId:string;actorRole:TargetRole;action:WorkflowAction;at:string;
 previousStatus:WorkflowStatus|null;status:WorkflowStatus;priorAssigneeId:string|null;assigneeId:string;version:number;reason:string|null;requestId:string};
export type WorkflowMetaDraft={state:'draft';purpose:'requested_followup';language:'bn';templateStatus:'provider_confirmation_required'};
export type WorkflowReminder={id:string;taskId:string;version:number;scope:"self"|"escalation";agencyId:string;module:WorkflowModule;kind:string;dueAt:string|null;recipientRole:TargetRole;
 status:string;priority:WorkflowPriority;delivery:string;metaBlocker?:string|null;metaDraft?:WorkflowMetaDraft|null};
export type WorkflowPage={userId:string;role:TargetRole;agencyId:string|null;asOf:string;view:WorkflowView;state:WorkflowState;total:number|null;hasMore:boolean;
 items:(WorkflowTask|WorkflowHistory|WorkflowSource|WorkflowRecipient|WorkflowReminder)[];
 summary:{total:number|null;mine:number|null;pending:number|null;overdue:number|null;completed:number|null};createModules:WorkflowModule[];canAssign:boolean;writesEnabled:boolean};
