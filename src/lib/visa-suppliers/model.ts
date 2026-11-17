export const VISA_SUPPLIER_COUNTRY = 'Saudi Arabia';
export type VisaSupplier = {id:string; name:string; createdAt:string};
export type VisaSupplierEntry = {
  id:string; supplierId:string; type:'bill'|'payment'|'zero_credit'; amountMinor:number;
  date:string; note:string|null; method:string|null; issuanceId:string|null; groupId:string|null;
  name:string|null; passportNo:string|null; originalBillId:string|null;
};
export type VisaSupplierSnapshot = {
  company:'alislah'; country:string; suppliers:VisaSupplier[]; entries:VisaSupplierEntry[];
  groups:{id:string;supplierId:string|null}[];
  pendingRates:{groupId:string;supplierId:string;issuedCount:number;identity:string}[];
};
export type VisaSupplierAction = 'supplier_add'|'payment_add'|'issued_zero';
const uuid = (value:unknown):value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const text = (value:unknown):value is string => typeof value === 'string';
const optionalText = (value:unknown) => value === null || text(value);
const optionalId = (value:unknown) => value === null || uuid(value);
const money = (value:unknown):value is number => Number.isSafeInteger(value) && Number(value) >= 0;
export function validLedgerDate(value:unknown):value is string {
  if (typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000')) return false;
  const parsed = new Date(value+'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===value;
}
export function ledgerToday() {return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function parseSupplierMoney(value:string):number|null {
  const ascii=value.trim().replace(/[০-৯]/g,digit=>String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));
  const match=/^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(ascii);
  if(!match)return null;
  const amount=Number(match[1])*100+Number((match[2]??'').padEnd(2,'0'));
  return Number.isSafeInteger(amount)?amount:null;
}
export function supplierTotals(entries:VisaSupplierEntry[],supplierId:string) {
  const own=entries.filter(entry=>entry.supplierId===supplierId);
  const gross=own.filter(e=>e.type==='bill').reduce((sum,e)=>sum+e.amountMinor,0);
  const credits=own.filter(e=>e.type==='zero_credit').reduce((sum,e)=>sum+e.amountMinor,0);
  const paid=own.filter(e=>e.type==='payment').reduce((sum,e)=>sum+e.amountMinor,0);
  const credited=new Set(own.filter(e=>e.type==='zero_credit').map(e=>e.originalBillId));
  const issued=own.filter(e=>e.type==='bill'&&!credited.has(e.id)).length;
  return {gross,credits,net:gross-credits,paid,balance:gross-credits-paid,issued};
}
export function checkedSupplierSnapshot(value:unknown):VisaSupplierSnapshot {
  const fail=()=>{throw Error('INVALID_VISA_SUPPLIER_RESPONSE');};
  if(!value||typeof value!=='object')return fail();
  const s=value as VisaSupplierSnapshot;
  if(s.company!=='alislah'||s.country!==VISA_SUPPLIER_COUNTRY||![s.suppliers,s.entries,s.groups,s.pendingRates].every(Array.isArray))return fail();
  if(s.suppliers.some(x=>!x||!uuid(x.id)||!text(x.name)||!x.name.trim()||!text(x.createdAt)))return fail();
  const supplierIds=new Set(s.suppliers.map(x=>x.id));
  if(supplierIds.size!==s.suppliers.length)return fail();
  if(s.entries.some(e=>!e||!uuid(e.id)||!supplierIds.has(e.supplierId)||!['bill','payment','zero_credit'].includes(e.type)||!money(e.amountMinor)||!validLedgerDate(e.date)||!optionalText(e.note)||!optionalText(e.method)||!optionalId(e.issuanceId)||!optionalId(e.groupId)||!optionalId(e.originalBillId)||!optionalText(e.name)||!optionalText(e.passportNo)))return fail();
  const entryIds=new Set(s.entries.map(e=>e.id));
  if(entryIds.size!==s.entries.length)return fail();
  const bills=new Map(s.entries.filter(e=>e.type==='bill').map(e=>[e.id,e]));
  const issueIds=new Set<string>(),credited=new Set<string>();
  for(const e of s.entries){
    if(e.type==='payment'){if(e.amountMinor<=0||e.issuanceId!==null||e.originalBillId!==null)return fail();continue;}
    if(!e.issuanceId||!e.groupId||!e.name||!e.passportNo)return fail();
    if(e.type==='bill'){if(e.originalBillId!==null||issueIds.has(e.issuanceId))return fail();issueIds.add(e.issuanceId);}
    else {const b=e.originalBillId?bills.get(e.originalBillId):null;if(!b||credited.has(b.id)||b.supplierId!==e.supplierId||b.issuanceId!==e.issuanceId||b.amountMinor!==e.amountMinor)return fail();credited.add(b.id);}
  }
  if(s.groups.some(g=>!g||!uuid(g.id)||!(g.supplierId===null||supplierIds.has(g.supplierId))))return fail();
  if(s.pendingRates.some(g=>!g||!uuid(g.groupId)||!supplierIds.has(g.supplierId)||!Number.isSafeInteger(g.issuedCount)||g.issuedCount<0||!text(g.identity)))return fail();
  for(const supplier of s.suppliers){const total=supplierTotals(s.entries,supplier.id);if(!Object.values(total).every(Number.isSafeInteger)||total.net<0)return fail();}
  return s;
}
