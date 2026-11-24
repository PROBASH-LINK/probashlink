'use client';

import {useId,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import {formatCurrencyMinor,reportCurrency} from '@/lib/company-finance/report-amounts';
import {ReadFailure} from '@/lib/dashboard/read-json';
import {DEFAULT_COUNTRY,REPORT_COUNTRIES} from '@/lib/finance/country-scope';
import type {CompanyId} from '@/lib/companies/catalog';
import {inboxHref,type CompanyScope,type Language} from '@/lib/master-dashboard/control-center';
import {exactCount,executivePage,matchesExecutiveWork,reportAvailability,responseAvailability,
  type Availability,type ExecutiveAssignments,type ExecutiveFinance,type WorkFilter} from '@/lib/master-dashboard/executive';
import {masterModuleHref} from '@/lib/master-dashboard/menu-routes';
import type {CompanySnapshot} from '@/lib/master-dashboard/model';
import {DAILY_COMPANIES,dailyReportToday} from '@/lib/reports/daily-assignment';
import s from './master-executive-overview.module.css';

type Agency = {id:CompanyId;name:string};
type Props = {agencies:Agency[];rows:CompanySnapshot[];scope:CompanyScope;language:Language;loading:boolean;error:boolean;
  preview:boolean;onAgency:(id:CompanyId)=>void;onViewAll:()=>void};

const statusText:Record<Availability,Record<Language,string>> = {
  loading:{bn:'লোড হচ্ছে',en:'Loading'},available:{bn:'তথ্য পাওয়া গেছে',en:'Available'},
  empty:{bn:'যাচাই করা হয়েছে · রেকর্ড নেই',en:'Verified Empty'},denied:{bn:'দেখার অনুমতি নেই',en:'Access Denied'},
  unavailable:{bn:'উৎস পাওয়া যাচ্ছে না',en:'Source Unavailable'},
};
const workFilters:Record<WorkFilter,Record<Language,string>> = {
  all:{bn:'সব অবস্থা',en:'All statuses'},overdue:{bn:'সময় পেরোনো ফলো-আপ',en:'Overdue follow-ups'},
  today:{bn:'আজকের ফলো-আপ',en:'Follow-ups due today'},new:{bn:'নতুন লিড আছে',en:'Has new leads'},
  unknown:{bn:'রিপোর্ট পাওয়া যায়নি',en:'Unavailable reports'},
};

async function readSummary(path:string, signal:AbortSignal, timeout:number) {
  const response=await fetch(path,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)])});
  if(!response.ok)throw new ReadFailure(response.status,'READ_UNAVAILABLE');
  return response.json();
}

function failureStatus(error:unknown):Availability {
  return error instanceof ReadFailure?responseAvailability(error.status):'unavailable';
}

function Status({value,language}:{value:Availability;language:Language}) {
  return <span className={s.status} data-state={value}>{statusText[value][language]}</span>;
}

function FinanceSummary({agency,language,onClose}:{agency:Agency;language:Language;onClose:()=>void}) {
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const [country,setCountry]=useState<(typeof REPORT_COUNTRIES)[number]>(DEFAULT_COUNTRY);
  const query=useQuery({queryKey:['master-executive-finance',agency.id,country],retry:false,gcTime:0,refetchOnWindowFocus:false,
    queryFn:async({signal}):Promise<ExecutiveFinance>=>{
      const params=new URLSearchParams({company:agency.id,country,view:'finance',summary:'executive'});
      const value=await readSummary(`/api/master/company-finance?${params}`,signal,62000);
      const minorFields=['amountMinor','paidMinor','dueMinor'] as const;
      if(value?.company!==agency.id||value.country!==country||!exactCount(value.passports)) throw Error('INVALID_FINANCE_SUMMARY');
      if(value.currencyStatus==='verified'){
        if(!value.currency || reportCurrency({currency:value.currency},[]).currency!==value.currency ||
          minorFields.some(field=>typeof value[field]!=='string'||!/^-?\d{1,30}$/.test(value[field]))||
          (value.passports===0&&minorFields.some(field=>value[field]!=='0'))) throw Error('INVALID_FINANCE_SUMMARY');
      }else if(!['unverified','mixed'].includes(value.currencyStatus)||value.currency!==null||minorFields.some(field=>value[field]!==null)){
        throw Error('INVALID_FINANCE_SUMMARY');
      }
      return value;
    },
  });
  const state=query.isFetching?'loading':query.isError?failureStatus(query.error):query.data?.passports===0?'empty':query.data?'available':'unavailable';
  return <section className={s.finance} aria-label={`${agency.name} · ${t('ফাইন্যান্স','Finance')}`}>
    <div className={s.controls}>
      <strong>{agency.name} · {t('মূল প্যাকেজের বর্তমান হিসাব','Current base package balances')}</strong>
      <label>{t('দেশ','Country')} <select value={country} onChange={event=>{
        const next=REPORT_COUNTRIES.find(item=>item===event.target.value);
        if(next)setCountry(next);
      }}>{REPORT_COUNTRIES.map(item=><option key={item}>{item}</option>)}</select></label>
      <button type="button" onClick={onClose}>{t('বন্ধ করুন','Close')}</button>
    </div>
    <div role="status"><Status value={state} language={language}/></div>
    {(state==='available'||state==='empty')&&query.data&&<p>{t('পাসপোর্ট','Passports')}: {query.data.passports}</p>}
    {(state==='available'||state==='empty')&&query.data&&query.data.currencyStatus!=='verified'&&<p role="status">{query.data.currencyStatus==='mixed'
      ?t('একাধিক বা পরস্পরবিরোধী মুদ্রা আছে। মোট হিসাব দেখানো যাচ্ছে না।','Multiple or conflicting currencies. Totals are unavailable.')
      :t('উৎসে মুদ্রা নিশ্চিত করা যায়নি। মোট হিসাব দেখানো যাচ্ছে না।','The source does not confirm the currency. Totals are unavailable.')}</p>}
    {(state==='available'||state==='empty')&&query.data?.currency&&<dl className={s.totals}>
      {([[t('বিল','Billed'),'amountMinor'],[t('আদায়','Collected'),'paidMinor'],[t('নথিভুক্ত বকেয়া','Recorded outstanding'),'dueMinor']] as const)
        .map(([label,field])=><div key={field}><dt>{label}</dt><dd>{formatCurrencyMinor(BigInt(query.data![field]!),query.data!.currency!,language)}</dd></div>)}
    </dl>}
    <div className={s.controls}>
      {state==='unavailable'&&<button type="button" onClick={()=>void query.refetch()}>{t('আবার চেষ্টা করুন','Retry')}</button>}
      <a href={masterModuleHref(agency.id,'finance')}>{t('ফাইন্যান্স সেন্টার খুলুন','Open Finance Center')}</a>
    </div>
  </section>;
}

export default function MasterExecutiveOverview({agencies,rows,scope,language,loading,error,preview,onAgency,onViewAll}:Props) {
  const titleId=useId();
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const number=new Intl.NumberFormat(language==='bn'?'bn-BD':'en-GB');
  const format=(n:unknown)=>exactCount(n)?number.format(n):'—';
  const [filter,setFilter]=useState<WorkFilter>('all');
  const [page,setPage]=useState(0);
  const [date,setDate]=useState('');
  const [dateInput,setDateInput]=useState('');
  const [financeCompany,setFinanceCompany]=useState<CompanyId|null>(null);
  const reportRows=new Map(error?[]:rows.map(row=>[row.id,row]));
  const filtered=agencies.filter(agency=>matchesExecutiveWork(reportRows.get(agency.id),filter,loading));
  const {current,pages,items}=executivePage(filtered,page);
  const activeFinance=items.find(item=>item.id===financeCompany);

  const daily=useQuery({queryKey:['master-executive-staff-day',scope,date],enabled:!preview&&Boolean(date),
    retry:false,gcTime:0,refetchOnWindowFocus:false,
    queryFn:async({signal}):Promise<ExecutiveAssignments>=>{
      const params=new URLSearchParams({company:scope,date,summary:'executive'});
      const value=await readSummary(`/api/admin/reports/hourly-assignments?${params}`,signal,25000);
      const companyIds:readonly CompanyId[]=scope==='all'?DAILY_COMPANIES:[scope];
      if(value?.date!==date||!Array.isArray(value.companies)||value.companies.length!==companyIds.length)
        throw Error('INVALID_STAFF_SUMMARY');
      const remaining=new Set(companyIds);
      for(const row of value.companies){
        if(!row||!remaining.delete(row.id)||
          [row.leadAssignments,row.chatAssignments,row.unansweredChats].some(count=>count!==null&&!exactCount(count)))
          throw Error('INVALID_STAFF_SUMMARY');
      }
      return value;
    },
  });
  const dailyRows=new Map(daily.isError||daily.isFetching?[]:daily.data?.companies.map(row=>[row.id,row]));
  const today=dailyReportToday();
  const dateState=daily.isFetching?'loading':daily.isError?failureStatus(daily.error):null;

  return <section className={s.panel} aria-labelledby={titleId}>
    <div className={s.header}>
      <h2 id={titleId}>{t('এক্সিকিউটিভ ওভারভিউ','Executive overview')}</h2>
      <button type="button" onClick={onViewAll}>{t('সব এজেন্সি দেখুন','View all agencies')}</button>
    </div>
    <div className={s.controls}>
      <label>{t('কাজের অবস্থা','Operational status')} <select value={filter} onChange={event=>{
        setFilter(event.target.value as WorkFilter);setPage(0);setFinanceCompany(null);
      }}>{(Object.keys(workFilters) as WorkFilter[]).map(key=><option value={key} key={key}>{workFilters[key][language]}</option>)}</select></label>
      {!preview&&<form className={s.dateForm} onSubmit={event=>{event.preventDefault();setDate(dateInput);}}>
        <label>{t('স্টাফ রিপোর্টের দিন · ঢাকা','Staff reporting day · Dhaka')}
          <input required type="date" min="2000-01-01" max={today} value={dateInput} onChange={event=>setDateInput(event.target.value)}/>
        </label>
        <button type="submit" disabled={!dateInput||date===dateInput}>{t('দিন প্রয়োগ করুন','Apply day')}</button>
        {date&&<button type="button" onClick={()=>{setDate('');setDateInput('');}}>{t('দিন সরান','Clear day')}</button>}
      </form>}
    </div>
    <p className={s.note}>{t('মূল রিপোর্ট ও কাজের ফিল্টার বর্তমান অবস্থার। বেছে নেওয়া দিনের তথ্য দৈনিক স্টাফ বরাদ্দে প্রযোজ্য।',
      'The main report and work filters use current records. The selected day applies to daily staff assignments.')}</p>
    {date&&<p className={s.note}>{t('দৈনিক স্টাফ রিপোর্ট','Daily staff report')} · <time dateTime={date}>{date}</time></p>}
    {dateState&&<div className={s.controls} role="status"><Status value={dateState} language={language}/>
      {dateState==='unavailable'&&<button type="button" onClick={()=>void daily.refetch()}>{t('স্টাফ রিপোর্ট আবার চেষ্টা করুন','Retry staff report')}</button>}</div>}
    {items.length>0?<div className={s.tableWrap} tabIndex={0} role="region" aria-labelledby={titleId}>
      <table className={s.table}>
        <thead><tr>{[
          t('এজেন্সি','Agency'),t('রিপোর্টের অবস্থা','Report status'),t('পাসপোর্ট','Passports'),t('লিড · নতুন','Leads · new'),
          t('রিক্রুটমেন্ট','Recruitment'),t('স্টাফ ফলো-আপ','Staff follow-ups'),t('ফাইন্যান্স','Finance'),
          ...(date?[t('দৈনিক স্টাফ বরাদ্দ','Daily staff assignments')]:[]),
        ].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{items.map(agency=>{
          const row=reportRows.get(agency.id),state=reportAvailability(row,loading);
          const show=state==='available'||state==='empty';
          const metrics=show?row?.metrics:null;
          const assignment=dailyRows.get(agency.id);
          return <tr key={agency.id}>
            <th scope="row"><button type="button" className={s.agency} onClick={()=>onAgency(agency.id)}>
              <span className={s.mark} aria-hidden="true"><CompanyLogoMark company={agency.id}/></span>{agency.name}</button></th>
            <td><Status value={state} language={language}/></td>
            <td>{format(metrics?.passports)}</td>
            <td>{format(metrics?.leads)} <small>· {format(metrics?.newLeads)}</small></td>
            <td>{show&&exactCount(row?.interviews)?<>{format(row.interviews)} <small>{t('সাক্ষাৎকার','interviews')}</small></>:'—'}</td>
            <td><span>{t('আজ','Today')} {format(metrics?.followupsToday)}</span><br/>
              <a href={inboxHref(agency.id,'followups')}>{t('মেয়াদ পেরোনো','Overdue')} {format(metrics?.followupsOverdue)}</a></td>
            <td><span>{format(show?row?.moneyReceipts:null)} {t('রসিদ','receipts')}</span>
              {!preview&&<button type="button" className={s.financeButton} aria-expanded={activeFinance?.id===agency.id}
                onClick={()=>setFinanceCompany(activeFinance?.id===agency.id?null:agency.id)}>{t('হিসাব দেখুন','View balances')}</button>}</td>
            {date&&<td>{assignment?<><span>{t('লিড','Leads')} {format(assignment.leadAssignments)} · {t('চ্যাট','Chats')} {format(assignment.chatAssignments)}</span><br/>
              <small>{t('উত্তর বাকি','Awaiting reply')} {format(assignment.unansweredChats)}</small></>:'—'}</td>}
          </tr>;
        })}</tbody>
      </table>
    </div>:<p role="status" className={s.note}>{loading?t('রিপোর্ট আসছে…','Loading reports…'):t('এই ফিল্টারে কোনো এজেন্সি নেই।','No agencies match this filter.')}</p>}
    {(items.length>0||date)&&<p className={s.note}>{t('“—” মানে সংখ্যা যাচাই করা যায়নি। দৈনিক বরাদ্দ Lead ON স্টাফের রিপোর্ট থেকে আসে।',
      '“—” indicates an unverified value. Daily assignments cover the Lead ON staff roster.')}</p>}
    {pages>1&&<div className={s.pagination} aria-label={t('এজেন্সি তালিকার পাতা','Agency list pagination')}>
      <button type="button" disabled={current===0} onClick={()=>{setPage(current-1);setFinanceCompany(null);}}><ChevronLeft size={16}/>{t('আগের পাতা','Previous')}</button>
      <span aria-live="polite">{format(current+1)} / {format(pages)}</span>
      <button type="button" disabled={current===pages-1} onClick={()=>{setPage(current+1);setFinanceCompany(null);}}>{t('পরের পাতা','Next')}<ChevronRight size={16}/></button>
    </div>}
    {activeFinance&&!preview&&<FinanceSummary key={activeFinance.id} agency={activeFinance} language={language} onClose={()=>setFinanceCompany(null)}/>}
  </section>;
}
