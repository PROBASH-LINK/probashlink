'use client';
import {Fragment,useEffect,useRef,useState,type ReactNode} from 'react';
import {useCountry} from '@/context/CountryContext';
import {useTheme} from '@/components/theme/ThemeProvider';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import TakamolWorkflowRow from './TakamolWorkflowRow';
import MofaWorkflowCard from './MofaWorkflowCard';
import MasterFlightTickets from './MasterFlightTickets';
import OkalaVisaWorkspace from './OkalaVisaWorkspace';
import TakamolStartPassportForm from './TakamolStartPassportForm';
import MofaStartPassportForm from './MofaStartPassportForm';
import mofaPlacement from './MofaStartPlacement.module.css';
import CenterSlipUpload from '@/components/work-center/CenterSlipUpload';
import master from '@/components/master-dashboard/master-control-center.module.css';
import s from './connected-workflow.module.css';
import {workflowStatusTone} from './workflow-status-colors';
import placement from './TakamolStartPlacement.module.css';
import modal from '@/components/workflow/workflow-dialog.module.css';
type Row={id:number;stage:string;passportId:number;name:string;passportNo:string;staff:string|null;status:string;medicalDate:string|null;reportDate:string|null;revision:number};
type Transport=typeof fetch;
const transport:Transport=(url,init)=>fetch(url,init);
const stages=[['medical','Medical'],['takamol','Takamol'],['mofa','MOFA & Finger'],['okala','OKALA'],['visa','VISA'],['manpower','Manpower']] as const;
function today(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(v=>v.type===k)?.value).join('-');}
function Section({stage,label,country,send,initiallyOpen=false}:{stage:string;label:string;country:string;send:Transport;initiallyOpen?:boolean}){
 const {language}=useCompanyAdminLanguage();
 const [sectionOpen,setSectionOpen]=useState(initiallyOpen);
 const [refreshToken,setRefreshToken]=useState(0);
 const [rows,setRows]=useState<Row[]|null>(null),[editable,setEditable]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[cursor,setCursor]=useState<number|null>(null);
 const [selected,setSelected]=useState<Row|null>(null),[status,setStatus]=useState('Pending'),[reportDate,setReportDate]=useState(''),[passportId,setPassportId]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),controllers=useRef(new Set<AbortController>()),working=useRef(false);
 useEffect(()=>()=>{for(const c of controllers.current)c.abort();},[]);
 async function request(url:string,body?:Record<string,unknown>){
  const c=new AbortController();controllers.current.add(c);
  try{const r=await send(url,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:c.signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const v=await r.json();if(!r.ok)throw Error(typeof v.error==='string'?v.error:'WORKFLOW_UNAVAILABLE');if(c.signal.aborted)throw new DOMException('Aborted','AbortError');return v;}finally{controllers.current.delete(c);}
 }
 async function load(more=false){
  if(working.current)return;working.current=true;setBusy(true);setError('');
  try{const q=new URLSearchParams({stage,country,after:String(more?cursor??0:0)}),v=await request('/api/workflow-records?'+q);
   if(!Array.isArray(v.records)||typeof v.canEdit!=='boolean'||v.records.some((r:Row)=>!Number.isSafeInteger(r.id)||!Number.isSafeInteger(r.passportId)||r.stage!==stage||typeof r.name!=='string'||typeof r.passportNo!=='string')||(v.nextCursor!==null&&!Number.isSafeInteger(v.nextCursor)))throw Error('INVALID_WORKFLOW_RESPONSE');
   setRows(old=>more?[...(old??[]),...v.records]:v.records);setEditable(v.canEdit);setCursor(v.nextCursor);setRefreshToken(value=>value+1);
  }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError')){setError('Records could not be loaded. Please retry.');setRows(null);}}
  finally{working.current=false;setBusy(false);}
 }
 useEffect(()=>{const refresh=()=>{if(rows!==null)void load();};window.addEventListener('probashlink:takamol-workflow-updated',refresh);return()=>window.removeEventListener('probashlink:takamol-workflow-updated',refresh);});
 function open(row:Row|null){setSelected(row);setStatus(row?.status??'Pending');setReportDate(row?.reportDate??today());setPassportId('');setError('');dialog.current?.showModal();}
 async function save(){
  if(working.current||!editable)return;
  if(!selected&&!/^[1-9][0-9]{0,15}$/.test(passportId)){setError('Enter the passport record ID from Passport List.');return;}
  if(selected&&stage==='medical'&&!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)){setError('Select the report date.');return;}
  working.current=true;setBusy(true);setError('');
  try{await request('/api/workflow-records',selected?{action:'update',id:selected.id,country,revision:selected.revision,status:stage==='medical'?'FIT':status,reportDate:stage==='medical'?reportDate:null}:{action:'add',stage,country,passportId:Number(passportId)});dialog.current?.close();working.current=false;await load();window.dispatchEvent(new Event('probashlink:takamol-workflow-updated'));}
  catch(e){setError(e instanceof Error&&e.message==='WORKFLOW_CHANGED'?'This record changed. Close the form and refresh before updating.':'Save was not confirmed. Refresh and check the record before retrying.');}
  finally{working.current=false;setBusy(false);}
 }
 return <details className={s.section} open={sectionOpen} onToggle={e=>{setSectionOpen(e.currentTarget.open);if(e.currentTarget.open&&rows===null&&!busy)void load();}}>
  <summary><strong>{label}<small>AL ISLAH</small></strong><span>{rows===null?'—':`${rows.length}${cursor!==null?'+':''}`}</span></summary>
  {error&&<p className={s.message} role="alert">{error}</p>}
  {busy&&<p className={s.message} role="status">Loading…</p>}
  {rows&&!rows.length&&!busy&&stage!=='takamol'&&<p className={s.message}>No records yet.</p>}
  {stage==='mofa'&&editable&&<div className={mofaPlacement.actions}><MofaStartPassportForm key={country} country={country} language={language} send={send} disabled={busy} onStarted={()=>{void load();window.dispatchEvent(new Event('probashlink:takamol-workflow-updated'));}}/></div>}
  {stage==='mofa'&&rows?.map(row=><MofaWorkflowCard key={`${country}:${row.id}:${row.passportId}:${row.passportNo}`} row={row} country={country} language={language} send={send} refreshToken={refreshToken} onUpdate={editable?()=>open(row):undefined} updateDisabled={busy}/>)}
  {stage!=='mofa'&&rows&&(rows.length>0||stage==='takamol')&&<div className={s.tableWrap}><table className={stage==='takamol'?placement.table:undefined}><thead className={s.workflowTableHead} data-workflow-header={stage}><tr><th>{language==='bn'?'যাত্রীর নাম':'Passenger name'}</th><th>{language==='bn'?'পাসপোর্ট নম্বর':'Passport number'}</th><th>Staff</th><th>Status</th>{stage==='medical'&&<><th>Medical date</th><th>Report date</th><th>PP + MC Slip</th></>}<th className={stage==='takamol'?placement.action:undefined}><div className={stage==='takamol'?placement.heading:undefined}><span>Action</span>{stage==='takamol'&&editable&&<TakamolStartPassportForm country={country} language={language} send={send} disabled={busy} onStarted={()=>{void load();window.dispatchEvent(new Event('probashlink:takamol-workflow-updated'));}}/>}</div></th></tr></thead><tbody>{stage==='takamol'&&!rows.length&&!busy&&<tr><td colSpan={5} className={s.message}>{language==='bn'?'এখনো কোনো যাত্রী নেই।':'No records yet.'}</td></tr>}{rows.map(row=>stage==='takamol'&&process.env.NEXT_PUBLIC_TAKAMOL_WORKFLOW_ENABLED==='true'?<TakamolWorkflowRow key={row.id} refreshToken={refreshToken} row={row} language={language} send={send}/>:<tr key={row.id}><td data-label={language==='bn'?'যাত্রীর নাম':'Passenger name'}><strong>{row.name}</strong></td><td data-label={language==='bn'?'পাসপোর্ট নম্বর':'Passport number'}>{row.passportNo}</td><td data-label="Staff">{row.staff||'—'}</td><td data-label="Status"><span className={`${s.status} ${s.workflowStatus}`} data-tone={workflowStatusTone(row.status)}>{stage==='manpower'&&row.status==='Pending'?'Not Ready':row.status}</span></td>{stage==='medical'&&<><td data-label="Medical date">{row.medicalDate||'—'}</td><td data-label="Report date">{row.reportDate||'—'}</td><td data-label="PP + MC Slip"><a href={`/api/medical-center-slips?passportId=${row.passportId}&file=1`} target="_blank" rel="noopener noreferrer">View</a></td></>}<td data-label="Action"><div className={s.rowActions}>{editable&&<button type="button" disabled={busy||(stage==='medical'&&row.status==='FIT')} onClick={()=>open(row)}>{stage==='medical'&&row.status==='FIT'?'Completed':'Update'}</button>}{stage==='medical'&&<CenterSlipUpload lockOnceUploaded passportId={row.passportId} name={row.name} passportNo={row.passportNo} language={language}/>}</div></td></tr>)}</tbody></table></div>}
  {cursor!==null&&<div className={s.message}><button type="button" disabled={busy} onClick={()=>void load(true)}>Load more</button></div>}
  <dialog ref={dialog} className={modal.dialog} aria-label={selected?'Update workflow record':'Add passport to workflow'} onCancel={e=>{if(busy)e.preventDefault();}}><form onSubmit={e=>{e.preventDefault();void save();}}><header className={modal.header}><h2>{selected?(stage==='medical'?'Update report':'Update record'):'Add passport'}</h2><button type="button" className={modal.close} aria-label="Close update form" disabled={busy} onClick={()=>dialog.current?.close()}>×</button></header><div className={modal.body}>{selected?<><div className={modal.identity}><strong>{selected.name}</strong><p className={modal.passport}><span>PP NO</span><b>{selected.passportNo}</b></p></div>{stage==='medical'?<div className={modal.reportFields}><label className={modal.dateField}><span className={modal.fieldTitle}><span aria-hidden="true" className={modal.calendarIcon}>▦</span>Report date</span><input type="date" value={reportDate} max={today()} required onChange={e=>setReportDate(e.target.value)}/></label><div className={modal.resultField}><span className={modal.fieldTitle}><span aria-hidden="true" className={modal.calendarIcon}>✓</span>Medical report</span><span className={modal.fitBadge}>FIT</span></div></div>:<label>Status<select value={status} onChange={e=>setStatus(e.target.value)}>{['Pending','Processing','Done'].map(v=><option key={v} value={v}>{stage==='manpower'&&v==='Pending'?'Not Ready':v}</option>)}</select></label>}</>:<label>Passport record ID<input inputMode="numeric" value={passportId} onChange={e=>setPassportId(e.target.value)} required/></label>}{error&&<p role="alert" className={modal.error}>{error}</p>}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button><button type="submit" disabled={busy}>{busy?'Saving…':selected&&stage==='medical'?'Mark as FIT':'Save'}</button></footer></form></dialog>
 </details>;
}
export default function FreshWorkflowWorkspace({send=transport,showFlightTickets=false,afterTakamol}:{send?:Transport;showFlightTickets?:boolean;afterTakamol?:ReactNode}){
 const {theme}=useTheme(),{selectedCountry}=useCountry();
 return <div className={`${master.shell} ${s.page}`} data-theme={theme}><header className={s.header}><div><h1>Workflow Status</h1><p>Passport List · AL ISLAH · {selectedCountry}</p></div><button type="button" onClick={()=>window.dispatchEvent(new Event('probashlink:takamol-workflow-updated'))}>আবার দেখুন</button></header>{stages.map(([stage,label])=>stage==='okala'?<OkalaVisaWorkspace key={selectedCountry+'okala-visa'} country={selectedCountry} send={send} renderLegacyManpower={initiallyOpen=><Section stage="manpower" label="Manpower" country={selectedCountry} send={send} initiallyOpen={initiallyOpen}/>}/>:stage==='visa'||stage==='manpower'?null:<Fragment key={selectedCountry+stage}><Section stage={stage} label={label} country={selectedCountry} send={send}/>{stage==='takamol'&&afterTakamol}</Fragment>)}{showFlightTickets&&selectedCountry==='Saudi Arabia'&&<MasterFlightTickets/>}</div>;
}
