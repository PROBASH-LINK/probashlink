import type {CompanyId} from '@/lib/companies/catalog';
import {currencyMinor, reportCurrency, type ReportCurrency} from '@/lib/company-finance/report-amounts';

function isCount(value:unknown):value is number {
  return typeof value==='number' && Number.isSafeInteger(value) && value>=0;
}

export type ExecutiveFinance = ReportCurrency & {company:CompanyId;country:string;passports:number;amountMinor:string|null;paidMinor:string|null;dueMinor:string|null};


type PackageBucket = {currency:string;count:number;amountMinor:string;paidMinor:string;dueMinor:string};
type ReceiptBucket = {currency:string;count:number;amountMinor:string};
type ReceiptCoverage = {
  approvedCount:number;unknownCurrencyCount:number;unknownAmountCount:number;
  unresolvedStatusCount:number;unresolvedCountryCount:number;buckets:ReceiptBucket[];
};
export type ClosingFinanceSummary = ExecutiveFinance & {
  packageBuckets:PackageBucket[];unknownPackageCount:number;receipts:ReceiptCoverage|null;
  coverage:{packages:'available'|'partial';receipts:'available'|'partial'|'unavailable'};
};

function record(value:unknown):value is Record<string,unknown> {
  return value!==null && typeof value==='object' && !Array.isArray(value);
}

function currencyCode(value:unknown):value is string {
  return typeof value==='string' && reportCurrency({currency:value},[]).currency===value;
}

function readPackages(input:unknown,company:CompanyId,country:string) {
  if(!record(input)||input.company!==company||input.country!==country||!Array.isArray(input.passports)||
    !Array.isArray(input.commissions)||!Array.isArray(input.transactions))return null;
  const ids=new Set<string>();
  const sums=new Map<string,{count:number;amount:bigint;paid:bigint;due:bigint}>();
  let unknownPackageCount=0;
  for(const row of input.passports) {
    if(!record(row)||(typeof row.id!=='string'&&!isCount(row.id))||!/^\d{1,19}$/.test(String(row.id)))return null;
    const id=BigInt(String(row.id)).toString();
    if(ids.has(id))return null;
    ids.add(id);
    const {currency}=reportCurrency(input,[row]);
    if(!currency){unknownPackageCount++;continue;}
    const amount=currencyMinor(row.amount,currency), paid=currencyMinor(row.paid,currency), due=currencyMinor(row.due,currency);
    if(amount===null||paid===null||due===null)return null;
    const bucket=sums.get(currency)??{count:0,amount:0n,paid:0n,due:0n};
    bucket.count++;
    bucket.amount+=amount;
    bucket.paid+=paid;
    bucket.due+=due;
    sums.set(currency,bucket);
  }
  const denomination=reportCurrency(input,input.passports);
  const packageBuckets=[...sums].sort(([a],[b])=>a.localeCompare(b)).map(([currency,bucket])=>({
    currency,count:bucket.count,amountMinor:String(bucket.amount),paidMinor:String(bucket.paid),dueMinor:String(bucket.due),
  }));
  const single=denomination.currency?sums.get(denomination.currency):null;
  const legacy:ExecutiveFinance={company,country,passports:ids.size,...denomination,
    amountMinor:denomination.currency?String(single?.amount??0n):null,
    paidMinor:denomination.currency?String(single?.paid??0n):null,
    dueMinor:denomination.currency?String(single?.due??0n):null};
  return {legacy,packageBuckets,unknownPackageCount};
}

export function executiveFinance(input:unknown,company:CompanyId,country:string):ExecutiveFinance|null {
  return readPackages(input,company,country)?.legacy??null;
}

const receiptCounts=['approvedCount','unknownCurrencyCount','unknownAmountCount','unresolvedCountryCount','unresolvedStatusCount'] as const;
const integerAmount=(value:unknown):value is string=>typeof value==='string'&&/^-?(?:0|[1-9]\d{0,39})$/.test(value);

function readReceiptCoverage(value:unknown,fromDatabase:boolean):ReceiptCoverage|null {
  if(!record(value)||!receiptCounts.every(key=>isCount(value[key]))||!Array.isArray(value.buckets))return null;
  const counts=Object.fromEntries(receiptCounts.map(key=>[key,value[key]])) as Omit<ReceiptCoverage,'buckets'>;
  const buckets:ReceiptBucket[]=[];
  const seen=new Set<string>();
  let allocated=counts.unknownCurrencyCount+counts.unknownAmountCount;
  const qualifiedEmpty=value.buckets.length===1&&receiptCounts.every(key=>counts[key]===0);
  for(const raw of value.buckets){
    if(!record(raw)||!currencyCode(raw.currency)||seen.has(raw.currency)||!isCount(raw.count))return null;
    seen.add(raw.currency);
    const amount=fromDatabase && typeof raw.amount==='string'?currencyMinor(raw.amount,raw.currency):null;
    const minor=fromDatabase?amount?.toString():raw.amountMinor;
    if(!integerAmount(minor))return null;
    if(raw.count===0){
      // The native receipt RPC declares its verified ledger denomination even for an empty selection.
      if(!qualifiedEmpty||raw.currency!=='BDT'||minor!=='0')return null;
    }else if(BigInt(minor)<=0n)return null;
    buckets.push({currency:raw.currency,count:raw.count,amountMinor:minor});
    allocated+=raw.count;
  }
  if(!Number.isSafeInteger(allocated)||allocated!==counts.approvedCount)return null;
  return {...counts,buckets:buckets.sort((a,b)=>a.currency.localeCompare(b.currency))};
}

function receiptStatus(receipts:ReceiptCoverage|null):ClosingFinanceSummary['coverage']['receipts'] {
  if(!receipts)return 'unavailable';
  return receipts.unknownCurrencyCount||receipts.unknownAmountCount||receipts.unresolvedStatusCount||receipts.unresolvedCountryCount
    ?'partial':'available';
}

export function closingFinanceSummary(input:unknown,company:CompanyId,country:string,receiptPayload:unknown):ClosingFinanceSummary|null {
  const packages=readPackages(input,company,country);
  if(!packages)return null;
  const {legacy,packageBuckets,unknownPackageCount}=packages;
  let receipts:ReceiptCoverage|null=null;
  if(receiptPayload!==null){
    if(!record(receiptPayload)||receiptPayload.company!==company||receiptPayload.country!==country)return null;
    receipts=readReceiptCoverage(receiptPayload,true);
    if(!receipts)return null;
  }
  return {...legacy,packageBuckets,unknownPackageCount,receipts,
    coverage:{packages:unknownPackageCount?'partial':'available',receipts:receiptStatus(receipts)}};
}

export function isClosingFinanceSummary(value:unknown,company:CompanyId,country:string):value is ClosingFinanceSummary {
  if(!record(value)||value.company!==company||value.country!==country||!isCount(value.passports)||
     !isCount(value.unknownPackageCount)||!Array.isArray(value.packageBuckets))return false;
  const packageBuckets=value.packageBuckets;
  const keys=['amountMinor','paidMinor','dueMinor'] as const;
  const seen=new Set<string>();
  let allocated=value.unknownPackageCount;
  for(const bucket of packageBuckets){
    if(!record(bucket)||!currencyCode(bucket.currency)||seen.has(bucket.currency)||!isCount(bucket.count)||
      bucket.count===0||!keys.every(key=>integerAmount(bucket[key])))return false;
    seen.add(bucket.currency);
    allocated+=bucket.count;
  }
  if(allocated!==value.passports||!Number.isSafeInteger(allocated))return false;
  if(seen.size>1&&value.currencyStatus!=='mixed')return false;
  if(seen.size===1&&value.unknownPackageCount===0&&value.currencyStatus!=='verified')return false;
  if(value.currencyStatus==='verified'){
    if(!currencyCode(value.currency)||value.unknownPackageCount!==0||seen.size>1||
      (seen.size===1&&!seen.has(value.currency))||!keys.every(key=>value[key]===(packageBuckets[0]?.[key]??'0')))return false;
  }else if(!['unverified','mixed'].includes(String(value.currencyStatus))||value.currency!==null||
    !keys.every(key=>value[key]===null))return false;
  const receipts=readReceiptCoverage(value.receipts,false);
  if(value.receipts!==null&&!receipts)return false;
  return record(value.coverage)&&value.coverage.packages===(value.unknownPackageCount?'partial':'available')&&
    value.coverage.receipts===receiptStatus(receipts);
}
