'use client';
import {useEffect,useMemo,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {RefreshCw,Download,ShieldCheck,Search} from 'lucide-react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import {companies,type CompanyId} from '@/lib/companies/catalog';
import {useFinanceLanguage} from '@/lib/company-finance/language';
import {currencyMinor,currencyTotal,formatCurrencyMinor,reportBalanceMatches,reportCurrency,type ReportCurrency} from '@/lib/company-finance/report-amounts';
import {REPORT_COUNTRIES} from '@/lib/finance/country-scope';
import {FinanceReportCountryProvider} from '@/components/finance-center/CountryScopeControl';
import {useCountry} from '@/context/CountryContext';
import CompanyPaidServices from './CompanyPaidServices';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import css from '@/components/mahmuda-finance/finance.module.css';
type Row=Record<string,string|number|null|undefined>;type Snapshot={company:CompanyId;country:string;currency?:string|null;currency_code?:string|null;passports:Row[];commissions:Row[];transactions:Row[]};
const sample=(company:CompanyId):Snapshot=>({company,country:'Saudi Arabia',currency:'BDT',passports:[{id:1,name:'Sample Customer',passport_no:'SAMPLE001',staff:'Sample Staff',amount:350000,paid:50000,due:300000,status:'Pending'}],commissions:[{id:1,passport_id:1,staff_name:'Sample Staff',currency:'BDT',amount:10000,status:'LOCKED'}],transactions:[]});
export default function CompanyFinanceCenter(props:{company:CompanyId;preview?:boolean}){return <FinanceReportCountryProvider><CompanyFinanceContent {...props}/></FinanceReportCountryProvider>;}
function CompanyFinanceContent({company,preview=false}:{company:CompanyId;preview?:boolean}){
 const {language,t,setLanguage}=useFinanceLanguage(),{language:companyLanguage,setLanguage:setCompanyLanguage}=useCompanyAdminLanguage();const {selectedCountry,setSelectedCountry,ready}=useCountry();
 const [tab,setTab]=useState<'overview'|'services'|'commissions'|'transactions'>('overview'),[revision,setRevision]=useState(0),[search,setSearch]=useState(''),[page,setPage]=useState(0);
 useEffect(()=>{if(companyLanguage!==language)setCompanyLanguage(language==='en'?'en':'bn');},[language,companyLanguage,setCompanyLanguage]);
 const query=useQuery({queryKey:['company-finance',company,selectedCountry,preview,revision],enabled:ready&&!preview,retry:false,queryFn:async({signal})=>{const response=await fetch(`/api/master/company-finance?${new URLSearchParams({company,view:'finance',country:selectedCountry})}`,{cache:'no-store',signal});const value=await response.json();if(!response.ok||value.company!==company||value.country!==selectedCountry||!['passports','commissions','transactions'].every(key=>Array.isArray(value[key])&&value[key].every((row:unknown)=>row!==null&&typeof row==='object'&&!Array.isArray(row))))throw Error('FINANCE_UNAVAILABLE');return value as Snapshot;}});
 const data=useMemo(()=>preview?{...sample(company),country:selectedCountry}:query.isSuccess?query.data:undefined,[preview,company,selectedCountry,query.isSuccess,query.data]);
 const error=query.isError?t('সম্পূর্ণ হিসাব যাচাই করা যায়নি। আবার চেষ্টা করুন; এটি শূন্য হিসাব নয়।','Complete accounts could not be verified. Please retry; this is not a zero balance.') : '';
 const pageScope=`${tab}:${search}:${company}:${selectedCountry}`;
 const [previousPageScope,setPreviousPageScope]=useState(pageScope);
 if(previousPageScope!==pageScope){setPreviousPageScope(pageScope);setPage(0);}
 const packageCurrency=data?reportCurrency(data,data.passports):null;
 const currencyStatus=(status:ReportCurrency['currencyStatus'])=>status==='mixed'
  ?t('একাধিক বা অসামঞ্জস্যপূর্ণ মুদ্রা','Multiple or conflicting currencies')
  :t('মুদ্রা নিশ্চিত নয়','Currency unverified');
 function packageTotal(field:'amount'|'paid'|'due'){
  if(!data||!packageCurrency?.currency) return currencyStatus(packageCurrency?.currencyStatus??'unverified');
  const total=currencyTotal(data.passports,field,packageCurrency.currency);
  return total===null?t('যাচাই প্রয়োজন','Review needed'):formatCurrencyMinor(total,packageCurrency.currency,language);
 }
 const rowCurrency=(row:Row)=>reportCurrency(tab==='overview'&&data?data:{},[row]);
 function money(row:Row,value:unknown){
  const denomination=rowCurrency(row);
  if(!denomination.currency){
   const raw=typeof value==='number'||typeof value==='string'?String(value).trim():'';
   return /^-?\d{1,13}(?:\.\d{1,8})?$/.test(raw)?raw+' · '+currencyStatus(denomination.currencyStatus):t('যাচাই প্রয়োজন','Review needed');
  }
  const minor=currencyMinor(value,denomination.currency);
  return minor===null?t('যাচাই প্রয়োজন','Review needed'):formatCurrencyMinor(minor,denomination.currency,language);
 }
 const rows=useMemo(()=>(data?.[tab==='commissions'?'commissions':tab==='transactions'?'transactions':'passports']??[]).filter(r=>[r.name,r.passport_no,r.staff,r.staff_name,r.subject,r.note].some(v=>String(v??'').toLowerCase().includes(search.toLowerCase()))),[data,tab,search]);
 const stateText=(value:unknown)=>language==='bn'?({Pending:'অপেক্ষমাণ',Approved:'অনুমোদিত',Rejected:'বাতিল',Delivered:'ডেলিভারি হয়েছে',LOCKED:'লক করা',UNLOCKED:'উন্মুক্ত',PAID:'পরিশোধিত'} as Record<string,string>)[String(value)]??String(value??''):String(value??'');
 const receiptHref=company==='alislah'?'/admin/passport-payments?company=alislah':`/management/agencies/${company}?module=receipts`;
 const savingsHref=`/admin/companies/${company}/finance?tab=savings`;
 const advanced=company==='mahmuda'||company==='ayman'?`/admin/${company}-finance`:`/admin/companies/${company}/finance?legacy=1`;
 function download(){if(!data)return;const fields=tab==='overview'?['passport_no','name','staff','amount','paid','due','status']:tab==='commissions'?['staff_name','passport_id','amount','status']:['date','staff_name','amount','type','note'];const cell=(v:unknown)=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff'+[[...fields,'currency','currency_status'],...rows.map(r=>{const d=rowCurrency(r);return [...fields.map(f=>r[f]),d.currency,d.currencyStatus];})].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=`${company}-${tab}-accounts.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <main className={css.root} lang={language} key={company}>{preview&&<p>{t('নমুনা তথ্য · কোনো হিসাব সংরক্ষণ হবে না','Sample data · No accounts will be saved')}</p>}<header className={css.header}><div className={css.brandHeading}><span style={{width:52,height:52,flexShrink:0,display:"inline-flex"}}><CompanyLogoMark company={company}/></span><div><span className={css.eyebrow}>{companies[company].name}</span><h1>{t('ফাইন্যান্স সেন্টার','Finance Center')}</h1><p>{t('মূল প্যাকেজ, সেবা, কমিশন ও লেনদেন — আলাদা হিসাবে এক জায়গায়।','Base packages, services, commissions and transactions — separate ledgers in one place.')}</p></div></div><div className={css.headerActions}><button aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button><button aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>English</button><button onClick={()=>setRevision(n=>n+1)}><RefreshCw size={16}/>{t('হালনাগাদ','Refresh')}</button><button disabled={!data||tab==='services'} onClick={download}><Download size={16}/>{t('রিপোর্ট','Export')}</button></div></header>
 <div className={css.toolbar}><label>{t('দেশ','Country')} <select value={selectedCountry} onChange={e=>setSelectedCountry(e.target.value)}>{REPORT_COUNTRIES.map(c=><option key={c}>{c}</option>)}</select></label><Link className={css.button} href={receiptHref}>{t('পাসপোর্ট পেমেন্ট যাচাই','PASSPORT PAYMENT VERIFICATION')}</Link><Link className={css.button} href={savingsHref}>{t('সঞ্চয় ও দেনা','Savings & Debt')}</Link><Link className={css.button} href={advanced}>{t('বিদ্যমান হিসাব পরিচালনা','Manage existing accounts')}</Link></div>
 {error&&<p role="alert" className={css.error}>{error}</p>}{!data&&!error&&<p role="status" className={css.skeleton}>{t('হিসাব লোড হচ্ছে…','Loading accounts…')}</p>}
 {data&&<><div className={css.metrics}>{[[t('পাসপোর্ট','Passports'),data.passports.length],[t('মূল প্যাকেজের বিল','Base package total'),packageTotal('amount')],[t('আদায়','Collected'),packageTotal('paid')],[t('বকেয়া','Outstanding'),packageTotal('due')]].map(([label,value])=><article className={css.metric} key={label}><p>{label}</p><strong>{value}</strong><small>{selectedCountry}</small></article>)}</div><nav className={css.tabs} aria-label={t('হিসাবের বিভাগ','Finance sections')}>{(['overview','services','commissions','transactions'] as const).map(id=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{({overview:t('পাসপোর্টের হিসাব','Passport accounts'),services:t('সেবা ও পেমেন্ট','Services & payments'),commissions:t('স্টাফের কমিশন','Staff commissions'),transactions:t('লেনদেন','Transactions')})[id]}</button>)}</nav>
 {tab==='services'?(selectedCountry==='Saudi Arabia'?<CompanyPaidServices company={company} preview={preview}/>:<p role="status" className={css.warning}>{t('এই সার্ভিসগুলো সৌদি আরবের জন্য। সার্ভিস খুলতে দেশ হিসেবে Saudi Arabia নির্বাচন করুন।','These services are for Saudi Arabia. Select Saudi Arabia to open service booking and payment.')}</p>):<><div className={css.toolbar}><label className={css.search}><Search size={16}/><input aria-label={t('হিসাব খুঁজুন','Search accounts')} placeholder={t('নাম, পাসপোর্ট বা স্টাফ…','Name, passport or staff…')} value={search} onChange={e=>setSearch(e.target.value)}/></label><span className={css.badge}><ShieldCheck size={14}/>{t('নিজ এজেন্সির হিসাব','Agency-only accounts')}</span></div><section className={css.panel}><div className={css.tableWrap}><table className={css.table}><thead><tr>{(tab==='overview'?[t('পাসপোর্ট / যাত্রী','Passport / customer'),t('স্টাফ','Staff'),t('মূল বিল','Base amount'),t('আদায়','Collected'),t('বকেয়া','Due'),t('অবস্থা','Status')]:tab==='commissions'?[t('স্টাফ','Staff'),t('পাসপোর্ট ID','Passport ID'),t('কমিশন','Commission'),t('অবস্থা','Status')]:[t('তারিখ','Date'),t('স্টাফ','Staff'),t('পরিমাণ','Amount'),t('ধরন','Type'),t('বিবরণ','Note')]).map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(page*15,(page+1)*15).map((r,index)=><tr key={r.id??index}>{(tab==='overview'?[<><strong>{r.passport_no}</strong><small>{r.name}</small></>,r.staff,money(r,r.amount),money(r,r.paid),money(r,r.due),!reportBalanceMatches(r,rowCurrency(r).currency)?t('হিসাব মিলিয়ে দেখুন','Balance review needed'):stateText(r.status)]:tab==='commissions'?[r.staff_name,r.passport_id,money(r,r.amount),stateText(r.status)]:[r.date,r.staff_name,money(r,r.amount),r.type,r.note]).map((v,i)=><td key={i}>{v??'—'}</td>)}</tr>)}</tbody></table></div>{!rows.length&&<p className={css.empty}>{t('এই নির্বাচনে কোনো রেকর্ড নেই।','No records for this selection.')}</p>}</section><div className={css.actions}><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>{t('আগের','Previous')}</button><span>{page+1} / {Math.max(1,Math.ceil(rows.length/15))}</span><button disabled={(page+1)*15>=rows.length} onClick={()=>setPage(p=>p+1)}>{t('পরের','Next')}</button></div></>}
 <p className={css.footerNote}>{t('সার্ভিসের ফি, স্টাফের কমিশন ও মূল প্যাকেজের টাকা একসঙ্গে যোগ করা হয় না। শুধু নির্বাচিত দেশের যাচাইকৃত সংযোগের রেকর্ড দেখানো হচ্ছে।','Service fees, staff commissions and base package payments remain separate. Records are scoped to the selected country through their existing ledger links.')}</p></>}
 </main>;
}
