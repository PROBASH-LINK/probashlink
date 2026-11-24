import 'server-only';
import type {CompanyId} from '@/lib/companies/catalog';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {staffRecordId,type EmployeeRow,type StaffAccessEvent,type StaffDirectory} from './model';

export function staffObject(value:unknown):Record<string,unknown>|null {
 return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
}

function unavailable():never {
 throw new AccessError(503,'STAFF_SERVICE_UNAVAILABLE');
}

const text=(value:unknown)=>typeof value==='string'?value:'';
const flag=(value:unknown)=>typeof value==='boolean'?value:null;

function rosterRow(value:unknown,company:CompanyId):EmployeeRow {
 const row=staffObject(value);
 if(!row || (row.company!==undefined&&row.company!==company) || typeof row.protected!=='boolean' ||
    typeof row.status!=='string' || !row.status || typeof row.role!=='string') unavailable();
 const id=row.id===null||row.id===undefined?null:staffRecordId(row.id);
 if(row.id!=null&&!id) unavailable();
 const state=staffObject(row.readiness);
 const readiness=state?{
  identity_verified:state.identity_verified===true,
  setup_complete:state.setup_complete===true,
  access_verified:state.access_verified===true,
  ready:state.ready===true,
  has_ready_session:state.has_ready_session===true,
  assignment_ready:state.assignment_ready===true,
  company_login_observed:state.company_login_observed===true,
  ...(typeof state.activation_required==='boolean'?{activation_required:state.activation_required}:{}),
  ...(typeof state.effective_ads_enabled==='boolean'?{effective_ads_enabled:state.effective_ads_enabled}:{}),
 }:undefined;
 return {id,name:text(row.name),username:text(row.username),email:typeof row.email==='string'?row.email:null,
  phone:text(row.phone),department:text(row.department),role:row.role,active:flag(row.active),on_ad:flag(row.on_ad),
  status:row.status,deleted_at:typeof row.deleted_at==='string'?row.deleted_at:undefined,readiness,
  request_id:isUuid(row.request_id)?row.request_id:null,protected:row.protected};
}

export function scopedStaffDirectory(value:unknown,company:CompanyId,page:number):Omit<StaffDirectory,'readOnly'> {
 const result=staffObject(value);
 if(!result||result.company!==company||result.page!==page||!Array.isArray(result.rows)||
    typeof result.total!=='number'||!Number.isSafeInteger(result.total)||result.total<0||
    typeof result.pageSize!=='number'||!Number.isSafeInteger(result.pageSize)||result.pageSize<1||
    result.rows.length>result.pageSize||result.rows.length>result.total) unavailable();
 return {company,page,pageSize:result.pageSize,total:result.total,rows:result.rows.map(row=>rosterRow(row,company)),
  ...(typeof result.deleted==='boolean'?{deleted:result.deleted}:{})};
}

export function scopedStaffHistory(value:unknown,company:CompanyId,staff:string):StaffAccessEvent[] {
 if(!Array.isArray(value)) unavailable();
 return value.map(item=>{
  const row=staffObject(item);
  if(!row||(row.company!==undefined&&row.company!==company)||(row.staff_id!=null&&staffRecordId(row.staff_id)!==staff)||
     typeof row.action!=='string'||!/^[a-z0-9][a-z0-9 _-]{0,79}$/i.test(row.action)||
     typeof row.created_at!=='string'||!Number.isFinite(Date.parse(row.created_at))) unavailable();
  return {action:row.action,created_at:row.created_at};
 });
}
