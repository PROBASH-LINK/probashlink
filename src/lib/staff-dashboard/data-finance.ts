import { isUuid } from '@/lib/security/policy';
import { requireReceiptAccountsActor } from '@/lib/receipt-accounts/server';
import { requireStaffAuthority } from './server';
import { denied, invalid, keysOnly, object, positiveId, receiptPermissions, revision, safeText, staffScope, unavailable } from './data';
import type { StaffReceiptOptions } from './contract';

const decimal=(s:unknown):s is string=>typeof s==='string'&&/^(0|[1-9]\d{0,10})(\.\d{1,2})?$/.test(s);
export function validReceiptAmount(value:unknown):value is string {
  if(!decimal(value))return false;
  const [whole,fraction='']=value.split('.');
  const minor=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
  return minor>0n&&minor<=1000000000000n;
}
export function receiptInput(value:Record<string,unknown>) {
  const {role,agency}=staffScope(value.role,value.agency);
  if(role!=='finance_staff')return denied();
  if(!keysOnly(value,['role','agency','passportId','accountId','requestId','amount','expected','confirmed'])||
    !positiveId(value.passportId)||!isUuid(value.accountId)||!isUuid(value.requestId)||!validReceiptAmount(value.amount)||!revision(value.expected)||value.confirmed!==true)return invalid();
  return {role,agency,passportId:value.passportId,accountId:value.accountId,requestId:value.requestId,amount:value.amount,expected:value.expected};
}
export async function receiptActor(request:Request,role:string,agency:string) {
  if(role!=='finance_staff')return denied();
  const actor=await requireStaffAuthority(role,agency,'finance.receipt.create');
  if(receiptPermissions.some(key=>!actor.permissions.includes(key)))return denied();
  if(agency!=='alislah')return {actor,available:false};
  // This writer posts an approved legacy receipt and independently checks its native collector.
  const native=await requireReceiptAccountsActor(agency,request);
  if(native.user.id!==actor.authority.userId)return denied();
  return {actor,available:native.snapshot.enabled===true};
}
export function receiptOptions(raw:unknown,agency:string,userId:string):StaffReceiptOptions {
  if(!object(raw)||raw.role!=='finance_staff'||raw.agencyId!==agency||typeof raw.available!=='boolean'||typeof raw.hasMore!=='boolean'||
     !Array.isArray(raw.passports)||raw.passports.length>20||!Array.isArray(raw.accounts))return unavailable();
  const passports=raw.passports.map(p=>{
    if(!object(p)||!positiveId(p.id)||!safeText(p.label,180)||!(typeof p.due==='string'&&/^(0|[1-9]\d{0,12})(\.\d{1,2})?$/.test(p.due))||!revision(p.revision))return unavailable();
    return {id:p.id,label:p.label,due:p.due,revision:p.revision};
  });
  const accounts=raw.accounts.map(a=>{
    if(!object(a)||!isUuid(a.id)||!safeText(a.label,180))return unavailable();
    return {id:a.id,label:a.label};
  });
  if(new Set(passports.map(p=>p.id)).size!==passports.length||new Set(accounts.map(a=>a.id)).size!==accounts.length||
      (!raw.available&&(passports.length||accounts.length||raw.hasMore)))return unavailable();
  return {userId,role:'finance_staff',agencyId:agency,available:raw.available,hasMore:raw.hasMore,passports,accounts};
}
