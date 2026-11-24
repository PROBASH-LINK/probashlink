import 'server-only';
import {createHash} from 'node:crypto';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {isSupportedCountry} from '@/lib/finance/country-scope';
import {currencyMinor,reportCurrency} from '@/lib/company-finance/report-amounts';

const domain='probashlink.master-finance.package-attestation.v1';
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);

function canonicalAmount(value:unknown,currency:string):string|null {
  // exactFinanceResponse retains a Number only after its original JSON decimal round-trips at this magnitude.
  if(typeof value!=='string'&&(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>=2**39))return null;
  if(currencyMinor(value,currency)===null)return null;
  const parts=/^(-?)(\d{1,30})(?:\.(\d{1,16}))?$/.exec(String(value));
  if(!parts)return null;
  const integer=parts[2].replace(/^0+(?=\d)/,'');
  const fraction=(parts[3]??'').replace(/0+$/,'');
  const decimal=integer+(fraction?'.'+fraction:'');
  return parts[1]&&decimal!=='0'?'-'+decimal:decimal;
}

function compatibleUnit(fields:Record<string,unknown>,currency:string) {
  return [fields.currency,fields.currency_code].every(value=>
    value==null||value===''||(typeof value==='string'&&value.trim().toUpperCase()===currency));
}

/** Apply an owner-supplied ledger denomination only to the exact, already-authorized response it describes. */
export function applyPackageAttestation<T>(input:T,company:CompanyId,country:string,setting:string|undefined):T {
  if(!setting||setting.length>512||!isCompanyId(company)||!isSupportedCountry(country)||!record(input)||
    input.company!==company||input.country!==country||!Array.isArray(input.passports)||!Array.isArray(input.commissions)||
    !Array.isArray(input.transactions)||!input.passports.length||input.passports.length>100000)return input;
  let policy:unknown;
  try{policy=JSON.parse(setting);}catch{return input;}
  if(!record(policy)||Object.keys(policy).length!==5||policy.company!==company||policy.country!==country||
    policy.rows!==input.passports.length||typeof policy.currency!=='string'||reportCurrency({currency:policy.currency},[]).currency!==policy.currency||
    typeof policy.sha256!=='string'||!/^[a-f0-9]{64}$/.test(policy.sha256)||!compatibleUnit(input,policy.currency))return input;
  const {currency}=policy;
  const rows=new Map<bigint,string>();
  for(const row of input.passports){
    if(!record(row)||!compatibleUnit(row,currency)||
      (typeof row.id!=='string'&&!(typeof row.id==='number'&&Number.isSafeInteger(row.id)))||
      !/^[1-9]\d{0,18}$/.test(String(row.id)))return input;
    const id=BigInt(row.id as number|string);
    if(id>9223372036854775807n||rows.has(id))return input;
    const amount=canonicalAmount(row.amount,currency),paid=canonicalAmount(row.paid,currency),due=canonicalAmount(row.due,currency);
    if(amount===null||paid===null||due===null)return input;
    rows.set(id,`${id}|${amount}|${paid}|${due}\n`);
  }
  const digest=createHash('sha256').update(`${domain}\n${company}\n${country}\n${currency}\n${rows.size}\n`);
  const ordered=[...rows.keys()].sort((a,b)=>a<b?-1:a>b?1:0);
  for(const id of ordered)digest.update(rows.get(id)!);
  return digest.digest('hex')===policy.sha256?{...input,currency}:input;
}
