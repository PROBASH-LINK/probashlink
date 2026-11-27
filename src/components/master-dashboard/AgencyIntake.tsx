'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import type {Language} from '@/lib/master-dashboard/control-center';
import s from './agency-dashboard.module.css';

export type Agency = {id:string;name:string|null;published:boolean|null;approved:boolean|null;receiving:boolean|null};
type ReadStatus = 'loading'|'ready'|'unavailable';
type Notice = 'saved'|'conflict'|'denied'|'uncertain';
const registryPath = '/api/admin/marketplace-agencies';
const savedEvent = 'probashlink:routing-rule-saved';

function readAgencies(value:unknown):Agency[] {
  if (!Array.isArray(value)) throw Error('AGENCY_LIST_UNAVAILABLE');
  const ids=new Set<string>();
  const flag=(field:unknown)=>typeof field==='boolean'?field:null;
  return value.map(row=>{
    if (typeof row?.id!=='string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(row.id) || row.id.length>60 || ids.has(row.id))
      throw Error('AGENCY_LIST_UNAVAILABLE');
    ids.add(row.id);
    return {id:row.id,name:typeof row.name==='string'?row.name:null,published:flag(row.published),
      approved:flag(row.approved),receiving:flag(row.receiving)};
  });
}

async function readRegistry(signal?:AbortSignal) {
  const timeout=AbortSignal.timeout(15000);
  const response=await fetch(registryPath,{cache:'no-store',credentials:'same-origin',
    signal:signal?AbortSignal.any([signal,timeout]):timeout});
  if (!response.ok) throw Error('AGENCY_LIST_UNAVAILABLE');
  return readAgencies((await response.json())?.agencies);
}

export function useAgencyIntake(enabled:boolean) {
  const [agencies,setAgencies]=useState<readonly Agency[]>([]);
  const [status,setStatus]=useState<ReadStatus>('loading');
  const [pending,setPending]=useState<ReadonlySet<string>>(new Set());
  const [notices,setNotices]=useState<ReadonlyMap<string,{code:Notice;readFailed:boolean}>>(new Map());
  const [wasEnabled,setWasEnabled]=useState(enabled);
  const confirmed=useRef<readonly Agency[]>([]);
  const writes=useRef(new Set<string>());
  const readController=useRef<AbortController|null>(null);
  const refreshDue=useRef(false);
  const ownEvent=useRef<Event|null>(null);
  const session=useRef<symbol|null>(null);
  if (wasEnabled!==enabled) {
    setWasEnabled(enabled);
    if (enabled) setStatus('loading');
    else {setAgencies([]);setNotices(new Map());setPending(new Set());}
  }

  const store=useCallback((rows:readonly Agency[])=>{
    confirmed.current=rows;
    setAgencies(rows);
  },[]);

  const read=useCallback(()=>{
    if (!enabled || !session.current) return;
    if (writes.current.size) {refreshDue.current=true;return;}
    readController.current?.abort();
    const controller=new AbortController();
    readController.current=controller;
    void readRegistry(controller.signal).then(rows=>{
      if (!controller.signal.aborted) {
        store(rows);
        setStatus('ready');
        setNotices(previous=>new Map([...previous].filter(([,notice])=>!notice.readFailed)));
      }
    },()=>{
      if (!controller.signal.aborted) setStatus('unavailable');
    }).finally(()=>{
      if (readController.current===controller) readController.current=null;
    });
  },[enabled,store]);
  const refresh=useCallback(()=>{
    if (enabled && session.current && !writes.current.size) setStatus('loading');
    read();
  },[enabled,read]);

  useEffect(()=>{
    if (!enabled) {confirmed.current=[];return;}
    const activeWrites=writes.current;
    session.current=Symbol();
    void read();
    const changed=(event:Event)=>{if (event!==ownEvent.current) void refresh();};
    const events=[savedEvent,'marketplace-agency-registered','probashlink:refresh-agency-intake'];
    events.forEach(name=>window.addEventListener(name,changed));
    return ()=>{
      session.current=null;
      activeWrites.clear();
      refreshDue.current=false;
      readController.current?.abort();
      events.forEach(name=>window.removeEventListener(name,changed));
    };
  },[enabled,read,refresh]);

  async function toggle(id:string,canEdit:boolean) {
    const currentSession=session.current;
    const row=confirmed.current.find(item=>item.id===id);
    if (!enabled || !currentSession || !canEdit || writes.current.has(id) || !row || row.receiving===null) return;
    const desired=!row.receiving;
    writes.current.add(id);
    setPending(new Set(writes.current));
    if (readController.current) {
      readController.current.abort();
      refreshDue.current=true;
    }

    let acknowledged=false;
    let code:Notice='uncertain';
    try {
      const response=await fetch(registryPath,{method:'PATCH',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),
        body:JSON.stringify({agency:id,expected:row.receiving,enabled:desired})});
      if (response.ok) {
        const result=await response.json();
        acknowledged=result?.agency===id && result.receiving===desired;
      } else if (response.status===409) code='conflict';
      else if (response.status===403) code='denied';
    } catch { /* An interrupted response leaves the write outcome unknown. */ }
    if (session.current!==currentSession) return;

    let observed:Agency|undefined;
    try {
      observed=(await readRegistry()).find(item=>item.id===id);
    } catch { /* Keep the last confirmed preference until a read succeeds. */ }
    if (session.current!==currentSession) return;

    const readFailed=typeof observed?.receiving!=='boolean';
    if (observed && !readFailed) {
      const verified=observed;
      store(confirmed.current.map(item=>item.id===id?verified:item));
      if (acknowledged) code=verified.receiving===desired?'saved':'conflict';
    }
    setNotices(previous=>new Map(previous).set(id,{code,readFailed}));
    if (code==='saved') {
      const event=new CustomEvent(savedEvent,{detail:{agency:id,receiving:desired}});
      ownEvent.current=event;
      window.dispatchEvent(event);
      ownEvent.current=null;
    }
    writes.current.delete(id);
    setPending(new Set(writes.current));
    if (!writes.current.size && refreshDue.current) {refreshDue.current=false;void refresh();}
  }
  return {agencies:enabled?agencies:[],status:enabled?status:'unavailable' as const,enabled,pending,notices,refresh,toggle};
}

const captions = {
  saved:['সেভ হয়েছে।','Saved.'],
  conflict:['ইতিমধ্যে বদলেছে। বর্তমান অবস্থা দেখুন।','Changed elsewhere. Check the current setting.'],
  denied:['এই পরিবর্তনের অনুমতি নেই।','Permission to change intake was denied.'],
  uncertain:['সেভ নিশ্চিত হয়নি। বর্তমান অবস্থা দেখুন।','Save unconfirmed. Check the current setting.'],
} as const;

export function AgencyIntakeSwitch({agency,name,intake,canEdit,language}:{
  agency:string;name:string;intake:ReturnType<typeof useAgencyIntake>;canEdit:boolean;language:Language;
}) {
  const bn=language==='bn';
  const row=intake.agencies.find(item=>item.id===agency);
  const checked=row?.receiving;
  const known=typeof checked==='boolean';
  const pending=intake.pending.has(agency);
  const approvalMissing=row?.approved!==true;
  const blocked=!canEdit || !intake.enabled || pending || !known;
  const text=bn?'নতুন লিড':'New leads';
  const notice=intake.notices.get(agency);
  const message=notice?captions[notice.code][bn?0:1]:null;
  const stale=known && (notice?.readFailed || intake.status==='unavailable');
  const state=checked?'ON':'OFF';

  return <div className={s.intakeControl}>
    <div className={s.intakeLine}><span>{text}</span>
      {known ? <button className={s.intakeSwitch} type="button" role="switch" aria-checked={checked}
        aria-label={name+' · '+text} title={!canEdit?(bn?'এই পরিবেশে শুধু অবস্থা দেখা যায়':'Intake is read-only in this environment'):undefined}
        disabled={blocked} onClick={()=>void intake.toggle(agency,canEdit)}>
        <span className={s.intakeTrack} aria-hidden="true"/><span>{state}</span>
      </button> : <span className={s.intakeUnknown}>{intake.enabled && intake.status==='loading' ?
        (bn?'লোড হচ্ছে…':'Loading…') : (bn?'তথ্য নেই':'Unavailable')}</span>}
    </div>
    {known && approvalMissing && <small className={s.intakeHint}>{row?.approved===false ?
      (bn?'এজেন্সির অনুমোদন বাকি':'Agency approval pending') : (bn?'অনুমোদনের তথ্য নেই':'Approval unavailable')}</small>}
    {pending || message ? <small role="status" className={s.intakeHint}>{pending?(bn?'সেভ হচ্ছে…':'Saving…'):message}</small>:null}
    {stale && <small className={s.intakeHint}>{bn?'সর্বশেষ যাচাইকৃত অবস্থা দেখানো হচ্ছে।':'Showing the last verified setting.'}</small>}
    {intake.enabled && !pending && (stale || (!known && intake.status!=='loading')) &&
      <button type="button" className={s.intakeRetry} aria-label={name+' · '+(bn?'আবার পড়ুন':'Retry reading intake')}
        onClick={()=>void intake.refresh()}>{bn?'আবার দেখুন':'Retry'}</button>}
  </div>;
}
