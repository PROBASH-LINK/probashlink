import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
export type NotificationTarget={company:CompanyId;kind:'lead'|'conversation'|'notice';id:string};
const positiveId=(v:unknown):v is string=>typeof v==='string'&&/^[1-9]\d{0,15}$/.test(v)&&Number.isSafeInteger(Number(v));
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function notificationTarget(value:unknown):value is NotificationTarget{
 if(!value||typeof value!=='object')return false;const v=value as Record<string,unknown>;
 return isCompanyId(v.company)&&(['lead','conversation','notice'].includes(String(v.kind)))&&(v.kind==='conversation'?typeof v.id==='string'&&uuid.test(v.id):positiveId(v.id));
}
export function notificationQuery(url:URL){
 const q=url.searchParams,company=q.get('company'),view=q.get('view')||'counts',notice=q.get('notice'),page=q.get('page')||'0';
 if(company!==null&&!isCompanyId(company)||!['counts','notices'].includes(view)||view==='notices'&&!company||notice!==null&&!positiveId(notice)||!/^\d{1,7}$/.test(page)||Number(page)>1000000)throw Error('INVALID_NOTIFICATION_REQUEST');
 const raw=q.get('targets')||'[]';if(raw.length>16000)throw Error('INVALID_NOTIFICATION_TARGETS');
 const targets:unknown=JSON.parse(raw);if(!Array.isArray(targets)||targets.length>100||!targets.every(notificationTarget)||new Set(targets.map(t=>`${t.company}:${t.kind}:${t.id}`)).size!==targets.length)throw Error('INVALID_NOTIFICATION_TARGETS');
 return {p_company:company,p_targets:targets,p_view:view,p_notice:notice,p_page:Number(page)};
}
export function notificationRead(value:unknown){
 if(!notificationTarget(value)||value.kind==='conversation')throw Error('INVALID_NOTIFICATION_READ');
 const through=(value as NotificationTarget&{through?:unknown}).through;
 if(typeof through!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(through)||!Number.isFinite(Date.parse(through)))throw Error('INVALID_NOTIFICATION_READ');
 const expectedUserId=(value as NotificationTarget&{expectedUserId?:unknown}).expectedUserId;if(typeof expectedUserId!=='string'||!uuid.test(expectedUserId))throw Error('INVALID_NOTIFICATION_READ');
 return {p_company:value.company,p_kind:value.kind,p_id:value.id,p_through:through,expectedUserId};
}
function record(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
function nonnegativeInteger(value:unknown):value is number{
 return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
}
function timestamp(value:unknown):value is string{
 return typeof value==='string'&&Number.isFinite(Date.parse(value));
}
export function validNotificationSnapshot(value:unknown,userId:string,company:string|null,authorizedCompanies:unknown){
 if(!record(value)||value.userId!==userId||value.company!==company||value.complete!==true||!Array.isArray(value.companies)||!value.companies.every(isCompanyId)||typeof value.revision!=='string'||!/^\d{16}$/.test(value.revision)||!timestamp(value.generatedAt)||!timestamp(value.since)||!Array.isArray(value.targets)||!record(value.counts))return false;
 const listed = new Set<string>(value.companies);
 if(!Array.isArray(authorizedCompanies)||!listed.size||listed.size!==value.companies.length||
  value.companies.some(id=>!authorizedCompanies.includes(id))||(company!==null&&!listed.has(company)))return false;
 const c=value.counts;
 if(!nonnegativeInteger(c.leads)||!nonnegativeInteger(c.messages)||!nonnegativeInteger(c.notices)||!nonnegativeInteger(c.total)||c.total!==c.leads+c.messages+c.notices)return false;
 return value.targets.every((target:unknown)=>{
  if(!record(target)||typeof target.unread!=='boolean')return false;
  const unread=target.unread;
  return notificationTarget(target)&&(!unread||listed.has(target.company));
 });
}
