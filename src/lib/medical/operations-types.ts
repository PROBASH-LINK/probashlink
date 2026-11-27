export type OperationsRole='manager'|'master'|'backup';
export type OperationsActor=Readonly<{subject:string;organization:string;role:OperationsRole;sector:'medical'}>;
export type BackupScope='work'|'exceptions';
export type WorkerName='assignment'|'documents'|'communication';
export const operationWorkers:readonly WorkerName[]=['assignment','documents','communication'];
export type OpsLevel=1|2|3;
export type ExceptionState='open'|'claimed'|'escalated'|'resolved'|'auto_resolved';
export type ExceptionCategory='assignment'|'capacity'|'documents'|'payment'|'complaint'|'communication'|'routine'|'security';
export type OpsSource=Readonly<{sourceRef:string;recordRef:string;category:ExceptionCategory;kind:string;level:OpsLevel;
  status:'open'|'resolved';observedAt:string;drilldown:string}>;
export type OpsAudit={id:string;action:string;at:string;previousHash:string;hash:string};
export type ExceptionView={id:string;recordRef:string;category:ExceptionCategory;kind:string;level:OpsLevel;state:ExceptionState;
  assignee:'self'|'assigned'|null;canClaim:boolean;createdAt:string;dueAt:string|null;evidenceRef:string;resolutionRef:string|null;
  recommended:'routine'|'review'|'owner_review';drilldown:string;synthetic:boolean;history:OpsAudit[]};
export type AutomationView={name:WorkerName;enabled:boolean;pending:number;failures:number;retryStatus:'clear'|'pending'|'paused';
  lastSuccess:string|null;lastFailure:string|null;auditRef:string|null};
export const policyKinds=['deadline_minutes','reminder_minutes','exception_escalation_count','partner_capacity','marketing_customer_percent',
  'compensation_limit_minor','package_price_minor','notification_interval_minutes','delegation_minutes'] as const;
export type PolicyKind=typeof policyKinds[number];
export type PolicyProposal={kind:PolicyKind;version:number;value:number;reason:string;proposedAt:string;effectiveAt:null;state:'proposed'};
export type GrantView={id:string;nomination:string;scope:BackupScope;startsAt:string;endsAt:string;state:'active'|'expired'|'revoked';reason:string};
export type OperationsView={role:OperationsRole;simulation:true;scope:BackupScope|null;criticalCount:number|null;exceptions:ExceptionView[];automation:AutomationView[];
  grants:GrantView[];nominations:{id:string}[];policies:PolicyProposal[];preferences:{exceptions:boolean;summary:boolean}|null;
  notifications:{id:string;level:OpsLevel;kind:string;channel:'official_meta_whatsapp';status:'queued_local'|'suppressed';path:string}[];audit:OpsAudit[]};
export class OperationsError extends Error{constructor(readonly code:string,readonly status:number){super(code);}}
export function opsCheck(v:unknown,code='invalid_input',status=400):asserts v{if(!v)throw new OperationsError(code,status);}
