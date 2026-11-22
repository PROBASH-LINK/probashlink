import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
export const employeeRoles=['Admin','HR','Operations','Staff'] as const;
export type EmployeeRole=typeof employeeRoles[number];
export type StaffLanguage='bn'|'en';
export function isEmployeeRole(value:unknown):value is EmployeeRole{return typeof value==='string'&&employeeRoles.includes(value as EmployeeRole);}
export function employeeRoleLabel(role:string,protectedOwner=false,language:StaffLanguage='en'){
 if(protectedOwner)return language==='bn'?'মাস্টার':'Master';
 const labels:Record<EmployeeRole,{bn:string;en:string}>={Admin:{bn:'এজেন্সি অ্যাডমিন',en:'Agency Admin'},HR:{bn:'অ্যাকাউন্টস',en:'Accounts'},Operations:{bn:'আইটি ও অপারেশনস',en:'IT & Operations'},Staff:{bn:'স্টাফ',en:'Staff'}};
 return isEmployeeRole(role)?labels[role][language]:(language==='bn'?'অনুমতি পর্যালোচনা প্রয়োজন':'Access review needed');
}
export function employeeRoleDescription(role:string,language:StaffLanguage='en'){
 const descriptions:Record<EmployeeRole,{bn:string;en:string}>={Admin:{bn:'নিজ এজেন্সির কাজ ও টিম পরিচালনা।',en:'Manage the agency workspace and team.'},HR:{bn:'অনুমতি অনুযায়ী রিসিপ্ট, পেমেন্ট স্লিপ ও হিসাবের কাজ।',en:'Receipts, payment slips and accounting within assigned permissions.'},Operations:{bn:'স্টাফের সুবিধা, এজেন্সির সব পাসপোর্ট ও workflow দেখা, নতুন পাসপোর্ট এন্ট্রি, service booking ও payment। লিড/চ্যাট শুধু নিজের বরাদ্দের; অর্থ অনুমোদন বা ইউজার ম্যানেজমেন্ট নয়।',en:'Staff tools plus agency-wide passports/workflow, passport registration, service booking and payment. Leads/chats remain assigned only. No financial approval or user management.'},Staff:{bn:'নিজের বরাদ্দ করা লিড, চ্যাট ও কাজ।',en:'Work on assigned leads, chats and tasks.'}};
 return isEmployeeRole(role)?descriptions[role][language]:'';
}
export type EmployeeDraft={name:string;username:string;email:string;phone:string;department:string;company:CompanyId;role:EmployeeRole};
export type EmployeeRow={id:string|null;name:string;username:string;email:string|null;phone:string;department:string;role:string;active:boolean|null;on_ad?:boolean|null;status:string;deleted_at?:string;readiness?:{identity_verified:boolean;setup_complete:boolean;access_verified:boolean;ready:boolean;has_ready_session:boolean;assignment_ready:boolean;company_login_observed:boolean;activation_required?:boolean;effective_ads_enabled?:boolean};request_id:string|null;protected:boolean};
export type StaffDirectory={company:CompanyId;page:number;pageSize:number;total:number;rows:EmployeeRow[];readOnly:boolean;deleted?:boolean};
export type StaffAccessEvent={action:string;created_at:string};

export function staffRecordId(value:unknown):string|null {
 const id=typeof value==='number'&&Number.isSafeInteger(value)?String(value):value;
 return typeof id==='string'&&/^[1-9]\d{0,17}$/.test(id)?id:null;
}
export function adsAvailability(row:EmployeeRow,readOnly:boolean,busy=false,target?:boolean){
 const known=Boolean(row.id)&&typeof row.on_ad==='boolean'&&typeof row.readiness?.effective_ads_enabled==='boolean'&&typeof row.readiness?.activation_required==='boolean'&&(row.protected||isEmployeeRole(row.role)),enabled=row.readiness?.effective_ads_enabled===true;
 const enabling=target??!enabled;
 const reason=row.status==='Deleted'?'deleted':row.status==='Transferred'?'transferred':!known?'unknown':readOnly?'preview':busy?'busy':enabling&&row.active!==true?'inactive':enabling&&row.readiness?.ready!==true?'setup':null;
 return {known,enabled,disabled:reason!==null,reason};
}
export function employeeRoleChange(role:unknown,expectedRole:unknown){
 if(!isEmployeeRole(role)||!isEmployeeRole(expectedRole)||role===expectedRole)throw Error('INVALID_EMPLOYEE');
 return {role,expectedRole};
}
export function employeeDraft(value:Record<string,unknown>):EmployeeDraft {
 if(Object.keys(value).some(k=>!['name','username','email','phone','department','company','role'].includes(k))||!isCompanyId(value.company)||!employeeRoles.includes(value.role as EmployeeRole))throw Error('INVALID_EMPLOYEE');
 const text=(key:string,max:number,min=0)=>{const v=value[key];if(typeof v!=='string'||/[\u0000-\u001f\u007f]/.test(v)||v.trim().length<min||v.trim().length>max)throw Error('INVALID_EMPLOYEE');return v.trim();};
 const result={name:text('name',150,2),username:text('username',40,3),email:text('email',254,3).toLowerCase(),phone:text('phone',30),department:text('department',80,1),company:value.company,role:value.role as EmployeeRole};
 if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,39}$/.test(result.username)||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))throw Error('INVALID_EMPLOYEE');
 return result;
}
export function connectionDetails(value:Record<string,unknown>){
 const clean=(key:string,max:number,min=0)=>{const v=value[key];if(typeof v!=='string'||/[\u0000-\u001f\u007f]/.test(v)||v.trim().length<min||v.trim().length>max)throw Error('INVALID_EMPLOYEE');return v.trim();};
 if(Object.keys(value).some(k=>!['email','phone','department'].includes(k)))throw Error('INVALID_EMPLOYEE');
 const result={email:clean('email',254,3).toLowerCase(),phone:clean('phone',30),department:clean('department',80,1)};
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))throw Error('INVALID_EMPLOYEE');
 return result;
}
export function staffError(code:string){
 const messages:Record<string,string>={STAFF_DELETED:'This user was deleted. Restore the user before changing access.',STAFF_TRANSFERRED:'Manage this user in their destination agency.',ACCOUNT_ALREADY_CONNECTED:'This employee already has a login. Refresh the staff list.',STAFF_SETUP_EXISTS:'Setup already exists for this employee. Refresh the list and open Manage.',ADS_ACCESS_UNAVAILABLE:'Complete verified account setup and enable user access before turning ADS on.',STAFF_STATE_CHANGED:'This setting changed. Refresh the staff list and try again.',SETUP_STILL_PROCESSING:'Setup may still be processing. Wait five minutes before reviewing it again.',IDENTITY_CONFLICT:'This account needs administrator review before it can be connected.',PREVIEW_READ_ONLY:'Preview only. Invitations and access changes are disabled.',EMAIL_ALREADY_REGISTERED:'This email already has an account or pending setup. Review it before adding access.',USERNAME_ALREADY_REGISTERED:'This username is already used in the selected agency.',REQUEST_CONFLICT:'This request changed. Close the form and start again.',INVALID_EMPLOYEE:'Check the employee details and try again.',OWNER_PROTECTED:'The master owner cannot be changed here.',ACCOUNT_NOT_MANAGED:'This employee has no connected login account.',INVITATION_NEEDS_REVIEW:'Invitation status is uncertain. Review the account before trying again.',STAFF_SETUP_NOT_ENABLED:'Employee invitations are not enabled yet.',INVALID_ACTION:'Choose a valid action.',EMAIL_COOLDOWN:'Please wait before sending another setup email.'};
 if(code==='INVITATION_SCOPE_CHANGED')return 'This invitation no longer matches the selected agency and employee. Refresh the staff list.';
 if(code==='STAFF_ACCESS_DENIED')return 'Your session does not have access to this staff action.';
 return messages[code]||'Could not complete the request. Please try again.';
}
