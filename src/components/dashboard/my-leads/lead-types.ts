export type LeadUser={role?:string;name?:string;username?:string;phone?:string};
export type LeadHistory={call_status:string;created_at:string;duration_seconds:number;staff_username:string;note?:string|null};
export type LeadListRecord={id:number;name:string;mobile:string;created_at:string;status:string;source:string;country?:string|null;target_country?:string|null;city?:string|null;assigned_to?:string|null;next_followup_date?:string|null;visit_date?:string|null;latestLog?:LeadHistory|null;responseTimeMins:number;[key:string]:unknown};
export type EscalatedLead={id?:string|number;full_name:string;phone_number:string;[key:string]:unknown};
