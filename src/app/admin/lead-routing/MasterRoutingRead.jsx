"use client";
import {ListChecks} from 'lucide-react';
import AgencyAccordion,{useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {useAgencyManagement} from '@/components/master-dashboard/AgencyManagement';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import { useEffect, useId, useRef, useState } from "react";
import { companyLabels, isCompanyId } from "@/lib/companies/catalog";
import { routingReason } from "@/lib/lead-routing/routing-status";
import panel from "@/components/master-dashboard/master-control-center.module.css";
import InquiryTimeline from './InquiryTimeline';
import CommunicationMonitor from "./CommunicationMonitor";
import s from "./routing.module.css";
import widgets from './operations-widgets.module.css';
const views = {
  assignments: "Assignments",
  unassigned: "Unassigned",
  history: "History",
  processing: "Processing",
};
function dhakaTime(value) {
  return value ? new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "—";
}
function LedgerRecords({scope, central, management, view, cursor, current, agencyName, changeView, setCursor, refresh}) {
  const label=useAgencyLabel();
  const visible=useManagementSectionVisible();
  const [selectedRow,setSelectedRow]=useState(null);
  const trigger=useRef(null),detailRef=useRef(null),detailId=useId();
  const data=current?.value;
  const selected=data?.rows.includes(selectedRow)?selectedRow:null;
  useEffect(()=>{
    if(selected) detailRef.current?.focus();
  },[selected]);
  function selectRecord(row) {
    if(!row.lead) return '—';
    return <button type="button" className={widgets.recordLink} aria-controls={detailId} aria-expanded={selected===row} onClick={event=>{
      trigger.current=event.currentTarget;setSelectedRow(row);if(selected===row) detailRef.current?.focus();
    }}>#{row.lead}</button>;
  }
  return <>
      <div className={s.tabs}>
        {Object.entries(views)
          .filter(([v]) => central || data?.mode==='account-ledger' || v !== "unassigned" || scope === "all")
          .map(([v, label]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                changeView(v);
              }}
            >
              {label}
            </button>
          ))}
      </div>
      {management && central && view==='assignments' && <section className={widgets.section} aria-label="Assignment board">
        <h4>{label(['বরাদ্দের অবস্থা','Assignment board'])}</h4>
        <dl className={widgets.board}>{[['assigned',label(['বরাদ্দপ্রাপ্ত','Assigned'])],['unassigned',label(['অপেক্ষমাণ','Unassigned'])]].map(([status,title])=>{
          const rows=data?.rows.filter(row=>Boolean(row.staff)===(status==='assigned'));
          const count=data?.counts?.[status];
          return <div key={status}><dt>{title}</dt><dd>{Number.isSafeInteger(count)?count:'—'}
            {rows?.length>0&&<ul>{rows.slice(0,3).map(row=><li key={row.lead}>{selectRecord(row)} · {routingReason(row.state)||'—'}</li>)}</ul>}
          </dd></div>;
        })}</dl>
      </section>}
      {management && central && <div id={detailId}>{selected && <section className={s.reportDetails} ref={detailRef} tabIndex={-1} aria-label={label(['নির্বাচিত রেকর্ড','Selected record'])}>
        <header><h4>{label(['বরাদ্দের বিবরণ','Routing detail'])} · #{selected.lead}</h4>
          <button type="button" onClick={()=>{setSelectedRow(null);trigger.current?.focus();}}>{label(['বন্ধ করুন','Close'])}</button></header>
        <dl className={widgets.recordFields}>
          <div><dt>{label(['বিষয়','Inquiry topic'])}</dt><dd>{selected.topic || '—'}</dd></div>
          <div><dt>{label(['এজেন্সি','Agency'])}</dt><dd>{agencyName(selected.agency) || '—'}</dd></div>
          <div><dt>{label(['স্টাফ','Staff'])}</dt><dd>{selected.staff_name || selected.staff || '—'}</dd></div>
          <div><dt>{label(['অবস্থা','Status'])}</dt><dd>{routingReason(selected.state) || '—'}</dd></div>
          {selected.occurred && <div><dt>{label(['ঘটনার সময় · ঢাকা','Event time · Dhaka'])}</dt><dd>{dhakaTime(selected.occurred)}</dd></div>}
          {selected.wait_reason && <div><dt>{label(['অপেক্ষার কারণ','Waiting reason'])}</dt><dd>{routingReason(selected.wait_reason)}</dd></div>}
        </dl>
        {visible && scope==='all' && /^[1-9][0-9]{0,17}$/.test(selected.lead) && <InquiryTimeline key={selected.lead} id={String(selected.lead)}/>}
      </section>}</div>}
      {!current && (
        <p role="status" className={s.note}>
          Loading assignments…
        </p>
      )}
      {current?.error && (
        <p role="alert" className={s.note}>
          {current.error}{" "}
          <button onClick={() => refresh()}>Retry</button>
        </p>
      )}
      {data && (
        <>
          {data.mode==='account-ledger'&&<p className={s.note} role="status">{label([
            'মূল অ্যাকাউন্টের রাউটিং খতিয়ান। মার্কেটপ্লেসের বিষয়, পছন্দের এজেন্সির অপেক্ষা ও বিস্তারিত সিদ্ধান্ত এখানে পাওয়া যাচ্ছে না।',
            'Account routing ledger. Marketplace topics, preferred-agency waiting records and enriched routing decisions are unavailable.',
          ])}</p>}
          {!central && <p className={s.note}>
            {data.counts.total} {data.mode==='account-ledger'?label(['চলমান লিড','open leads']):'open WhatsApp leads'} · {data.counts.assigned}{" "}
            assigned · {data.counts.unassigned} unassigned
            {view === "unassigned" && data.counts.clarifications > 0 &&
              ` · ${data.counts.clarifications} awaiting clarification`}
          </p>}
          {data.rows.length ? (
            <div className={s.scroll}>
              <table>
                <thead>
                  <tr>
                    {[
                      "Lead",
                      ...(central ? ["Inquiry topic", "Preferred agency"] : []),
                      view === "history" ? "Agency" : "Assigned agency",
                      view === "history" ? "Staff" : "Assigned staff",
                      "Status",
                      ...(central && view !== "history" ? ["Assigned · Dhaka", "Waiting reason"] : []),
                      ...(view === "history" ? ["Event time · Dhaka"] : []),
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, index) => (
                    <tr key={view === "history" ? index : row.lead}>
                      <td>{management && central ? selectRecord(row) : central && row.lead ? <InquiryTimeline id={String(row.lead)}/> : row.lead}</td>
                      {central && <>
                        <td>{row.topic || "—"}{row.country && <small className="block">{row.country}{row.work && row.work !== row.topic ? " · "+row.work : ""}</small>}</td>
                        <td>{agencyName(row.requested_agency) || (row.channel ? "No preference" : "—")}</td>
                      </>}
                      <td>{agencyName(row.agency) || "—"}</td>
                      <td>{row.staff_name ? row.staff_name+" · "+row.staff : row.staff || "—"}</td>
                      <td>{central && view !== "history" && !row.staff ? "Waiting" : row.state?.replaceAll("_", " ") || "—"}{row.owner_needs_followup && " · manager follow-up"}</td>
                      {central && view !== "history" && <>
                        <td>{dhakaTime(row.assigned_at)}{!row.staff && row.received_at && <small className="block">Received {dhakaTime(row.received_at)}</small>}</td>
                        <td>{row.staff ? "—" : routingReason(row.wait_reason || row.state)}
                          {row.state === "preferred_agency_unavailable_consent_required" && row.wait_reason && row.wait_reason !== row.state &&
                            <small className="block">Customer consent required to switch agency</small>}
                        </td>
                      </>}
                      {view === "history" && (
                        <td>{dhakaTime(row.occurred)}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={panel.empty}>No records for this view.</p>
          )}
          <div className={s.tabs}>
            {cursor && <button onClick={() => setCursor(null)}>Latest</button>}
            {data.next && (
              <button onClick={() => setCursor(data.next)}>
                Older records
              </button>
            )}
            <button onClick={() => refresh()}>Refresh</button>
          </div>
        </>
      )}
  </>;
}
/**
 * @param {{scope: string, central?: boolean, canEdit?: boolean,
 * sample?: {agencies: ReadonlyArray<{id:string,name:string}>, asOf:string,
 * read:typeof import('@/lib/lead-routing/master-communication-report').getReportResponse,
 * period:'all'|'today'|'week', channel:string}}} props
 */
export default function MasterRoutingRead({ scope, central = false, canEdit = false, sample }) {
  const label = useAgencyLabel();
  const management = useAgencyManagement();
  const sharedDirectory = management?.agencyDirectory;
  const [filter, setFilter] = useState(scope);
  const [directory, setAgencies] = useState([]);
  const agencies = (sample?.agencies ?? sharedDirectory?.agencies ?? directory)
    .filter(a=>scope==='all' || a.id===scope);
  const [directoryError,setDirectoryError]=useState("");
  const [directoryRevision,reloadDirectory]=useState(0);
  const [ledgerOpen,setLedgerOpen]=useState(false);
  const [ledgerAgency,setLedgerAgency]=useState('');
  useEffect(() => {
    if (!central || sample || sharedDirectory) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch('/api/admin/marketplace-agencies', {cache:'no-store',signal:controller.signal});
        if (!response.ok) throw Error(response.status === 403 ? 'Master permission is required to read the agency directory.' :
          'Agency directory request failed (HTTP '+response.status+').');
        const data = await response.json();
        if (!Array.isArray(data.agencies)) throw Error('The server did not return an agency directory.');
        if (!controller.signal.aborted) {setAgencies(data.agencies);setDirectoryError('');}
      } catch (error) {
        if (!controller.signal.aborted) setDirectoryError(error instanceof TypeError ? 'Could not connect to the agency directory.' : error.message);
      }
    }
    void refresh();
    window.addEventListener('marketplace-agency-registered',refresh);
    return () => { window.removeEventListener('marketplace-agency-registered',refresh); controller.abort(); };
  }, [central,directoryRevision,sample,sharedDirectory]);
  const [view, setView] = useState("assignments"),
    [cursor, setCursor] = useState(null),
    [revision, setRevision] = useState(0),
    [result, setResult] = useState(null);
  const params = new URLSearchParams({ scope: central ? ledgerAgency || filter : scope, view });
  if (cursor) params.set("before", cursor);
  const query = params.toString(),
    key = query + "#" + revision;
  useEffect(() => {
    if (sample || (central && !ledgerOpen)) return;
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch("/api/admin/lead-routing?" + query, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok)
          throw Error(
            response.status === 403
              ? "Routing access denied"
              : "Routing data unavailable",
          );
        const value = await response.json();
        if (!Array.isArray(value?.rows)) throw Error('Routing data unavailable');
        if (!controller.signal.aborted) setResult({ key, value });
      } catch (e) {
        if (!controller.signal.aborted) setResult({ key, error: e.message });
      }
    }
    void read();
    return () => controller.abort();
  }, [query, key, central, ledgerOpen,sample]);
  const current = result?.key === key ? result : null;
  const agencyName = (id) => agencies.find(a => a.id === id)?.name || companyLabels[id] || id;
  const changeView = next => {setView(next);setCursor(null);};
  const ledger = <LedgerRecords key={key} scope={params.get('scope')} central={central&&current?.value?.mode!=='account-ledger'} management={management} view={view}
    cursor={cursor} current={current} agencyName={agencyName} changeView={changeView} setCursor={setCursor} refresh={()=>setRevision(v=>v+1)}/>;
  if (!central) return <AgencyAccordion icon={ListChecks} label={['রাউটিং ও বরাদ্দ','Routing & assignments']}>{ledger}</AgencyAccordion>;
  const fullLedger=!sample && <AgencyAccordion id="agency-routing-assignments" icon={ListChecks} open={management?true:undefined}
          label={['রাউটিং ও বরাদ্দ','Routing & assignments']} onToggle={e=>setLedgerOpen(e.currentTarget.open)}>
          {ledgerOpen && scope==='all' && agencies.some(a=>!isCompanyId(a.id)) && <label>রেকর্ডের এজেন্সি <select value={ledgerAgency} onChange={e=>{
            setLedgerAgency(e.target.value);setCursor(null);
          }}><option value="">রিপোর্টের এজেন্সি</option>
            {agencies.filter(a=>!isCompanyId(a.id)).map(a=><option key={a.id} value={a.id}>{a.name || a.id}</option>)}
          </select></label>}
          {ledgerOpen&&ledger}
        </AgencyAccordion>;
  return <CommunicationMonitor ledger={fullLedger} onLedgerView={changeView} agency={filter} canEdit={canEdit && !sample} sampleReportReader={sample?.read}
        sampleAsOf={sample?.asOf} initialPeriod={sample?.period} initialChannel={sample?.channel}>
        <label>{label(['এজেন্সি','Agency'])} <select value={filter} onChange={event => {
            setFilter(event.target.value); setLedgerAgency(''); setCursor(null); setView('assignments');
          }}>
            {scope==='all'&&<option value="all">{label(['সব এজেন্সি','All agencies'])}</option>}
            {filter!=="all" && !agencies.some(a=>a.id===filter) && <option value={filter}>{agencyName(filter)}</option>}
            {agencies.filter(a=>isCompanyId(a.id)).map(a=><option key={a.id} value={a.id}>{a.name || a.id}</option>)}
        </select></label>
        {(sharedDirectory?.status==='unavailable'||directoryError)&&<p className={`${s.reportNotice} ${s.filterNotice}`} role="alert">{directoryError||'Agency directory unavailable.'} <button type="button" onClick={()=>sharedDirectory?sharedDirectory.refresh():reloadDirectory(n=>n+1)}>আবার চেষ্টা করুন</button></p>}
      </CommunicationMonitor>;
}
