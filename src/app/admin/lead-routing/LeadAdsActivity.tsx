'use client';

import {useEffect, useState} from 'react';
import {getReportResponse, stamp} from '@/lib/lead-routing/master-communication-report';
import s from './routing.module.css';

type Lead = {id: string; form: string; agency: string | null; staff: string | null; createdAt: string};
type Result = {enabledForms: number; total: number; inquiries: Lead[]; next: string | null};
type Campaign = {campaign:string; leads:number; qualified:number; events:number; duplicates:number; suspected:number};
const rate=(count:number,total:number)=>total?(100*count/total).toFixed(1)+'%':'—';

function CampaignQuality({agency}:{agency:string}) {
  const [open,setOpen]=useState(false);
  const [rows,setRows]=useState<Campaign[] | null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const query=new URLSearchParams({view:'wa-campaign-quality'});
    if(agency!=='all')query.set('agency',agency);
    async function load(){
      try{
        const response=await getReportResponse('/api/admin/communication?'+query,controller.signal);
        const data=await response.json();
        if(!response.ok||!Array.isArray(data)||!data.every(row=>typeof row?.campaign==='string'&&
          ['leads','qualified','events','duplicates','suspected'].every(key=>Number.isSafeInteger(row[key])&&row[key]>=0)))throw Error();
        if(!controller.signal.aborted)setRows(data);
      }catch{if(!controller.signal.aborted)setFailed(true);}
    }
    void load();
    return ()=>controller.abort();
  },[open,agency]);
  return <details className={s.detail} onToggle={e=>{
    setOpen(e.currentTarget.open);setRows(null);setFailed(false);
  }}><summary>WhatsApp বিজ্ঞাপন · অনুসন্ধানের মান</summary>
    {open&&(failed?<p role="status">এই সংযোগে ক্যাম্পেইনের মানের রিপোর্ট পাওয়া যায়নি।</p>
      :!rows?<p role="status">লোড হচ্ছে…</p>:!rows.length?<p>এই পরিসরে যাচাইকৃত ক্যাম্পেইন রেকর্ড নেই।</p>
      :<div className={s.scroll}><table className={s.reportTable}><thead><tr>
        <th>ক্যাম্পেইন</th><th>অনুসন্ধান</th><th>যোগ্য অনুসন্ধান</th><th>পুনরায় ডেলিভারি</th><th>সন্দেহজনক বার্তা</th>
      </tr></thead><tbody>{rows.map(row=><tr key={row.campaign}><th>{row.campaign}</th><td>{row.leads}</td>
        <td>{row.qualified} · {rate(row.qualified,row.leads)}</td><td>{row.duplicates} · {rate(row.duplicates,row.events+row.duplicates)}</td>
        <td>{row.suspected} · {rate(row.suspected,row.events)}</td></tr>)}</tbody></table></div>)}
  </details>;
}

export default function LeadAdsActivity({agency}: {agency: string}) {
  const [open, setOpen] = useState(false);
  const [before, setBefore] = useState('');
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Result | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const query = new URLSearchParams({view: 'lead-ads'});
    if (agency !== 'all') query.set('agency', agency);
    if (before) query.set('before', before);
    async function read() {
      try {
        const response = await getReportResponse('/api/admin/communication?' + query, controller.signal);
        const body = await response.json();
        if (!Number.isInteger(body?.enabledForms) || !Number.isInteger(body?.total) || !Array.isArray(body?.inquiries)) {
          throw Error('Lead Ads-এর তথ্য পাওয়া যায়নি।');
        }
        if (!controller.signal.aborted) {
          setPage(body);
          setError('');
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setPage(null);
          setError(cause instanceof Error ? cause.message : 'Lead Ads-এর তথ্য পড়া যায়নি।');
        }
      }
    }
    void read();
    return () => controller.abort();
  }, [open, agency, before, revision]);

  function refresh(cursor = '') {
    setPage(null);
    setError('');
    setBefore(cursor);
    setRevision(value => value + 1);
  }

  return <><CampaignQuality key={agency} agency={agency}/><details className={s.detail} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Facebook Lead Ads · ফর্মের অনুসন্ধান</summary>
    {open && <>
      {error ? <p role="alert">{error}</p> : !page ? <p role="status">ফর্মের অনুসন্ধান লোড হচ্ছে…</p> : <>
        <p>Page-এর অনুমোদিত সক্রিয় ফর্ম · {page.enabledForms} · নির্বাচিত এজেন্সির অনুসন্ধান · {page.total}</p>
        {page.inquiries.length > 0 && <div className={s.scroll}><table className={s.reportTable}>
          <thead><tr><th>অনুসন্ধান</th><th>ফর্ম ID</th><th>এজেন্সি</th><th>Staff</th><th>জমার সময় · ঢাকা</th></tr></thead>
          <tbody>{page.inquiries.map(lead => <tr key={lead.id}>
            <th scope="row">#{lead.id}</th><td>{lead.form}</td><td>{lead.agency ?? 'বরাদ্দ বাকি'}</td>
            <td>{lead.staff ?? 'বরাদ্দ বাকি'}</td><td>{stamp(lead.createdAt)}</td>
          </tr>)}</tbody>
        </table></div>}
        {page.next && <button type="button" onClick={() => refresh(page.next!)}>আগের অনুসন্ধান</button>}
      </>}
      <button type="button" onClick={() => refresh()}>{before ? 'সাম্প্রতিক অনুসন্ধান' : 'হালনাগাদ করুন'}</button>
    </>}
  </details></>;
}
