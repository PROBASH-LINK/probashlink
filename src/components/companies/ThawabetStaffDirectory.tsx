'use client';
import {useWorkspaceCompany} from './CompanyRuntime';
import StaffDirectory,{type StaffDirectoryAdapter} from '@/components/staff/StaffDirectory';
function createAdapter(company:import('@/lib/companies/catalog').IsolatedCompanyId):StaffDirectoryAdapter{return {readOnly:true,load:async()=>{
 const rows:Record<string,unknown>[]=[];let page=1,total:number|null=null;
 do{
  const response=await fetch(`/api/companies/${company}/modules?module=staff&page=${page}`,{cache:'no-store'});
  if(!response.ok)throw Error('STAFF_UNAVAILABLE');
  const data=await response.json();
  if(data.company!==company||data.module!=='staff'||data.page!==page||data.pageSize!==30||!Number.isSafeInteger(data.total)||!Array.isArray(data.rows)||data.rows.length>30)throw Error('INVALID_COMPANY_RESPONSE');
  if(total!==null&&total!==data.total)throw Error('STAFF_CHANGED');total=data.total;
  if(data.rows.length===0&&rows.length<total!)throw Error('INCOMPLETE_STAFF_RESPONSE');
  rows.push(...data.rows);page++;
 }while(rows.length<total!);
 return rows;
}};}
export default function ThawabetStaffDirectory(){
 const company=useWorkspaceCompany();return <><p className="px-6 py-3 text-sm">Company staff directory</p><StaffDirectory workspace={createAdapter(company)}/></>;}
