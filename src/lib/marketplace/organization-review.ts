import {isCompanyId, type CompanyId} from '../companies/catalog';

export type AgencyRegistration = {id:string;name:string;registration:string;kind:'recruiting'|'travel';publish:boolean};
const agencyId = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export function parseAgencyRegistration(value:unknown):AgencyRegistration|null {
  if (!value || typeof value!=='object' || Array.isArray(value)) return null;
  const row=value as Record<string,unknown>;
  if(Object.keys(row).length!==5 || Object.keys(row).some(key=>!['id','name','registration','kind','publish'].includes(key)))return null;
  const text=(field:string,max:number,required=true)=>{
    const value=row[field];
    return typeof value==='string' && value.length<=max && !/[\u0000-\u001f\u007f]/.test(value) && (!required||value.trim())?value.trim():null;
  };
  const id=text('id',60),name=text('name',120),registration=text('registration',80,false);
  if(!id||!agencyId.test(id)||['all','new','demo'].includes(id)||!name||registration===null||
     !['recruiting','travel'].includes(String(row.kind))||typeof row.publish!=='boolean')return null;
  return {id,name,registration,kind:row.kind as AgencyRegistration['kind'],publish:row.publish};
}
export type AgencyReview = {
  id:string;name:string|null;published:boolean|null;approved:boolean|null;receiving:boolean|null;
  stage:'approval-pending'|'setup-required'|'access-review'|'unconfirmed';
  workspaceCompany:CompanyId|null;
};
/** Derive review hints from existing RPC flags; never persist or invent lifecycle columns. */
export function readAgencyReviews(value:unknown):AgencyReview[] {
  if(!Array.isArray(value))throw Error('REGISTRY_UNAVAILABLE');
  const seen=new Set<string>();
  return value.map((input:unknown)=>{
    if(!input||typeof input!=='object'||Array.isArray(input))throw Error('REGISTRY_UNAVAILABLE');
    const row=input as Record<string,unknown>;
    if(typeof row.id!=='string'||row.id.length>60||!agencyId.test(row.id)||seen.has(row.id))throw Error('REGISTRY_UNAVAILABLE');
    seen.add(row.id);
    for(const flag of ['published','approved','receiving'])if(row[flag]!==null&&typeof row[flag]!=='boolean')throw Error('REGISTRY_UNAVAILABLE');
    if(row.name!==null&&(typeof row.name!=='string'||!row.name.trim()||row.name.length>120))throw Error('REGISTRY_UNAVAILABLE');
    const approved=row.approved as boolean|null,published=row.published as boolean|null,receiving=row.receiving as boolean|null;
    const workspaceCompany=isCompanyId(row.id)?row.id:null;
    const stage=approved===null||published===null||receiving===null?'unconfirmed':!approved?'approval-pending':!workspaceCompany?'setup-required':'access-review';
    return {id:row.id,name:row.name as string|null,published,approved,receiving,stage,workspaceCompany};
  });
}
export function reviewStaffHref(row:AgencyReview):string|null {
  return row.stage==='access-review'&&row.workspaceCompany?'/admin/staff?company='+row.workspaceCompany:null;
}
