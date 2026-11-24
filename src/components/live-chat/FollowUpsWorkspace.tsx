// ফাইল পাথ: src/app/management/dashboard/follow-ups/page.tsx
"use client";

import styles from "@/components/live-chat/CallOutcomeModal.module.css";

import { useState, useEffect, useCallback, useRef } from "react";
import {followupReadDelay,type FollowupReadScope} from '@/lib/live-chat/followup-read-policy';
import {normalizePhone} from "@/lib/phone";
import {dhakaTaskDay,leadTaskState,priorityLabels,taskDay,taskLabels,taskPriority,type TaskState} from '@/lib/staff-work/tasks';
import {followupNotificationDraft} from '@/lib/staff-work/notification-draft';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';

import toast from "react-hot-toast";

import { useCountry } from "@/context/CountryContext";
import {
  Loader2, X, PhoneCall, Timer, Save, PhoneForwarded,
  Edit2, Check, Flame, AlertTriangle, Clock, Calendar
} from "lucide-react";

async function saveFollowup(input: Record<string, unknown>) {
  const response = await fetch('/api/follow-ups', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input), keepalive: true,
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw { code: result.error || 'FOLLOWUP_NOT_SAVED' };
  window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));
  return result;
}

function saveFailureMessage(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'PREVIEW_READ_ONLY') return 'Saving is unavailable in preview. Your notes are kept.';
  if (code === 'FOLLOWUP_CHANGED') return 'Lead details changed. Review the latest details and retry; your notes are kept.';
  if (code === 'SIGN_IN_REQUIRED' || code === 'INVALID_SESSION') return 'Please sign in again. Your entries are still in this form.';
  if (code === 'FOLLOWUP_OWNER_REQUIRED' || code === 'ACCESS_DENIED') return 'You cannot update this lead. Select one assigned to you.';
  return 'Could not save. Your entries are still here. Check your connection and try again.';
}

// 🎯 নতুন ও আপডেটেড কুইক-নোট ট্যাগ


type FollowupLead={id:number;name:string;mobile:string;status?:string|null;assigned_to?:string|null;target_country?:string|null;next_followup_date?:string|null;visit_date?:string|null;latestLog?:{id:number;call_status?:string|null;note?:string|null;created_at?:string|null}|null};
export type FollowUpsAdapter={company?:IsolatedCompanyId;readOnly:boolean;name:string;save:(input:Record<string,unknown>)=>Promise<Record<string,unknown>>;send:(input:Record<string,unknown>)=>Promise<Response>;load:(input:{period:string;page:number;search:string;country:string})=>Promise<{rows:FollowupLead[];total:number;counts:{today:number;overdue:number;upcoming:number;all:number}}>};
export default function FollowUpsPage({workspace,teamView=false}:{workspace?:FollowUpsAdapter;teamView?:boolean}={}) {

  const { selectedCountry } = useCountry();
  const persistFollowup=workspace?workspace.save:saveFollowup;

  const [leads, setLeads] = useState<FollowupLead[]>([]);
  const [loading, setLoading] = useState(true);


  const [searchTerm, setSearchTerm] = useState("");
  const [filterDate, setFilterDate] = useState("Today");
  const [taskStatus,setTaskStatus]=useState<TaskState|'all'>('all');
  const [assignee,setAssignee]=useState('');
  const [draftLead,setDraftLead]=useState<number|null>(null);
  const [tabCounts, setTabCounts] = useState({ today: 0, overdue: 0, upcoming: 0, all: 0 });

  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const pendingActions = useRef(new Set<number>());
  const activeCallId = useRef<number | null>(null);
  const [updatingFollowups, setUpdatingFollowups] = useState<number[]>([]);

  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<FollowupLead|null>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  const [editing,setEditing] = useState<FollowupLead|null>(null);
  const editingId=editing?.id??null;
  const [editDate, setEditDate] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [editNote, setEditNote] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const getTodayStr = () => dhakaTaskDay(new Date());

  const [loadError,setLoadError]=useState('');
  const fetchVersion=useRef(0);
  const fetchController=useRef<AbortController|null>(null);
  const previousRead=useRef<FollowupReadScope|null>(null);
  const cancelFetch=useCallback(()=>{++fetchVersion.current;fetchController.current?.abort();},[]);
  const fetchFollowUps = useCallback(async () => {
    const version=++fetchVersion.current;fetchController.current?.abort();const controller=new AbortController();fetchController.current=controller;setLoading(true);setLoadError('');
    try{
      if(workspace){const data=await workspace.load({period:filterDate,page,search:searchTerm.trim(),country:selectedCountry||'All'});if(version!==fetchVersion.current)return;setLeads(data.rows);setTotalCount(data.total);setTabCounts(data.counts);return;}
      const response=await fetch(`/api/follow-ups/list?${new URLSearchParams({period:filterDate,page:String(page),search:searchTerm.trim(),country:selectedCountry||'All'})}`,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('Could not load follow-ups. Please retry.');
      const data=await response.json();if(version!==fetchVersion.current)return;
      setLeads(data.rows);setTotalCount(data.total);setTabCounts(data.counts);
      if(!data.rows.length&&page>0)setPage(previous=>Math.max(0,previous-1));
    }catch(error){if(version===fetchVersion.current)setLoadError((error as Error).message);}
    finally{if(version===fetchVersion.current)setLoading(false);}
  }, [page, searchTerm, selectedCountry, filterDate,workspace]);

  useEffect(() => {
    const scope={search:searchTerm.trim(),period:filterDate,country:selectedCountry||'All',workspace};
    const delay=followupReadDelay(previousRead.current,scope);previousRead.current=scope;
    const timer=delay?setTimeout(()=>void fetchFollowUps(),delay):undefined;
    if(!delay)void fetchFollowUps();
    return()=>{clearTimeout(timer);cancelFetch();};
  }, [fetchFollowUps, selectedCountry,searchTerm,filterDate,workspace,cancelFetch]);

  useEffect(() => {
      let interval: NodeJS.Timeout;
      if (isTimerRunning && callStartTime) {
          interval = setInterval(() => { setCallTimer(Math.min(86400, Math.max(0, Math.floor((Date.now() - callStartTime) / 1000)))); }, 1000);
      }
      const handleVisibilityChange = () => {
          if (document.visibilityState === 'visible' && isTimerRunning) {
              setCallTimer(Math.min(86400, Math.max(0, Math.floor((Date.now() - (callStartTime ?? Date.now())) / 1000))));
              setIsTimerRunning(false);
              setCallStartTime(null);
          }
      };
      if (isTimerRunning) document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
          clearInterval(interval);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
  }, [isTimerRunning, callStartTime]);

  const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const [messageLead,setMessageLead]=useState<{id:number;name:string;next_followup_date?:string|null}|null>(null),[messageText,setMessageText]=useState(''),[messageBusy,setMessageBusy]=useState(false),[messageError,setMessageError]=useState('');
  const messagePending=useRef<{key:string;id:string}|null>(null),messageLock=useRef(false);
  const openMessage=(lead:{id:number;name:string;next_followup_date?:string|null})=>{setMessageLead(lead);setMessageText(`আসসালামু আলাইকুম ${lead.name}। ${workspace?.name??'AL ISLAH INTERNATIONAL'} থেকে আপনার আবেদনের বিষয়ে যোগাযোগ করছি। কথা বলার সুবিধাজনক সময় জানাবেন।`);setMessageError('');};
  async function sendMessage(){
    if(workspace?.readOnly){setMessageError('Sending is unavailable in preview.');return;}
    if(!messageLead||messageLock.current||!messageText.trim())return;
    messageLock.current=true;setMessageBusy(true);setMessageError('');
    const key=JSON.stringify([messageLead.id,messageText.trim()]);if(messagePending.current?.key!==key)messagePending.current={key,id:crypto.randomUUID()};
    try{
      const input={lead_id:messageLead.id,message_text:messageText.trim(),request_id:messagePending.current.id};
      const r=workspace?await workspace.send(input):await fetch('/api/follow-ups/message',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});const data=await r.json();
      if(!r.ok||!data.success){const errors:Record<string,string>={RESPONSE_WINDOW_CLOSED:'Reply window closed. Wait for a customer message or use an approved template.',TEMPLATE_REQUIRED:'An approved template is required to start messaging.',NOT_AUTHORIZED:'You cannot message this lead.',CONVERSATION_CONFLICT:'Chat ownership needs admin review.',SEND_NEEDS_REVIEW:'Send status is uncertain. Check delivery before sending again.'};throw Error(errors[data.error]||'Send status is uncertain. Check Delivery Monitor.');}
      toast.success('Message accepted. Delivery status will update.');
      messagePending.current=null;setMessageLead(null);window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));
      // Preserve the existing acknowledgement, only after the API accepts the message.
      await acknowledgeOverdue(messageLead);
    }catch(error){setMessageError((error as Error).message);}finally{messageLock.current=false;setMessageBusy(false);}
  }

  const openCallModal = (lead: FollowupLead) => {
      activeCallId.current = lead.id;
      setActiveCallLead(lead);
      setCallTimer(0);
      setIsTimerRunning(false);
      setCallStartTime(null);
      setCallStatus("");
      setCallNote("");
      setFollowupDate(lead.next_followup_date || "");
      setVisitDate(lead.visit_date || "");
      setIsCallModalOpen(true);
  };

  const acknowledgeOverdue = async (lead: Pick<FollowupLead,'id'|'next_followup_date'>) => {
      if(workspace?.readOnly)return;
      if (!lead.next_followup_date || lead.next_followup_date >= getTodayStr() || pendingActions.current.has(lead.id)) return;
      pendingActions.current.add(lead.id);
      setUpdatingFollowups(current => [...current, lead.id]);
      try {
          const result = await persistFollowup({ action: 'acknowledge', lead_id: lead.id, expected_date: lead.next_followup_date });
          if(typeof result.next_followup_date!=='string')throw Error('FOLLOWUP_NOT_SAVED');
          const savedDate=result.next_followup_date;
          setActiveCallLead((current) => current?.id === lead.id ? { ...current, next_followup_date: savedDate } : current);
          // Saving call feedback must not restore the old overdue date.
          if (activeCallId.current === lead.id) {
              setFollowupDate(current => current === lead.next_followup_date ? savedDate : current);
          }
          toast.success('Moved to Today.');
          await fetchFollowUps();
      } catch {
          toast.error('Could not update follow-up. It remains overdue.');
      } finally {
          pendingActions.current.delete(lead.id);
          setUpdatingFollowups(current => current.filter(id => id !== lead.id));
      }
  };

  const handleStartCall = () => {
      if(!activeCallLead)return;
      if(workspace?.readOnly)return;
      setCallStatus("");
      setCallTimer(0);
      setIsTimerRunning(true);
      setCallStartTime(Date.now());
      window.location.href = `tel:${normalizePhone(String(activeCallLead.mobile||''))}`;
  };

  const handleStopCall = () => {
      if(callStartTime!==null)setCallTimer(Math.min(86400,Math.max(0,Math.floor((Date.now()-callStartTime)/1000))));
      setIsTimerRunning(false);
      setCallStartTime(null);
  };



  const handleSaveFeedback = async (e: React.FormEvent) => {
      if(workspace?.readOnly){e.preventDefault();return;}
      e.preventDefault();
      if (!activeCallLead || !callStatus || isTimerRunning || isSavingFeedback) return;
      if (pendingActions.current.has(activeCallLead.id)) return;
      if(followupDate&&!taskDay(followupDate)){toast.error('Choose a valid follow-up date.');return;}
      pendingActions.current.add(activeCallLead.id);
      setIsSavingFeedback(true);
      try {
          await persistFollowup({
              action: 'feedback', lead_id: activeCallLead.id,
              expected_date: activeCallLead.next_followup_date,
              expected_log_id: activeCallLead.latestLog?.id || null,
              duration_seconds: callTimer, call_status: callStatus, note: callNote,
              next_followup_date: followupDate || null,
              visit_date: callStatus === 'Will Visit Office' ? visitDate || null : null,
          });

          toast.success("Call outcome saved.");
          setIsCallModalOpen(false);
          fetchFollowUps();
      } catch (err) {
          toast.error(saveFailureMessage(err));
      } finally {
          pendingActions.current.delete(activeCallLead.id);
          setIsSavingFeedback(false);
      }
  };

  const startEditing = (item: FollowupLead) => {
      setEditing(item);
      setEditDate(item.next_followup_date || "");
      setEditStatus(item.latestLog?.call_status || "");
      setEditNote(item.latestLog?.note || "");
  };

  const cancelEditing = () => setEditing(null);

  const saveEditing = async (leadId: number) => {
      if(workspace?.readOnly||loading||loadError||editing?.id!==leadId||pendingActions.current.has(leadId))return;
      const current=leads.find(lead=>lead.id===leadId);
      const originalDate=editing.next_followup_date??null,originalLog=editing.latestLog?.id??null;
      if(!current||(current.next_followup_date??null)!==originalDate||(current.latestLog?.id??null)!==originalLog||
          current.assigned_to!==editing.assigned_to||current.latestLog?.note!==editing.latestLog?.note||
          current.latestLog?.call_status!==editing.latestLog?.call_status) {
          toast.error('This follow-up changed. Reload its current assignment and deadline before saving.');return;
      }
      if(editDate&&!taskDay(editDate)){toast.error('Choose a valid follow-up date.');return;}
      if((editDate||null)===originalDate&&editStatus===(editing.latestLog?.call_status??'')&&editNote===(editing.latestLog?.note??'')){
          cancelEditing();return;
      }
      pendingActions.current.add(leadId);
      setIsSavingEdit(true);
      try {
          await persistFollowup({
              action: 'edit', lead_id: leadId, log_id: originalLog, expected_date: originalDate,
              next_followup_date: editDate || null, call_status: editStatus, note: editNote,
          });
          toast.success("Follow-up saved.");
          cancelEditing();
          fetchFollowUps();
      } catch (err) {
          toast.error(saveFailureMessage(err));
      } finally {
          pendingActions.current.delete(leadId);
          setIsSavingEdit(false);
      }
  };

  const getFollowupBadge = (dateStr: string) => {
      if(!taskDay(dateStr))return <span>Deadline unavailable</span>;
      const today = getTodayStr();
      if (dateStr === today) return <span className="bg-surface-orange-100 text-ink-orange-700 px-2.5 py-1 rounded-full text-xs print:text-[10px] font-black uppercase flex items-center gap-1 animate-pulse"><Flame size={12}/> Call Today</span>;
      if (dateStr < today) return <span className="bg-surface-red-100 text-ink-red-700 px-2.5 py-1 rounded-full text-xs print:text-[10px] font-black uppercase flex items-center gap-1"><AlertTriangle size={12}/> Overdue</span>;
      return <span className="bg-surface-blue-100 text-ink-blue-700 px-2.5 py-1 rounded-full text-xs print:text-[10px] font-black uppercase flex items-center gap-1"><Clock size={12}/> Upcoming</span>;
  };

  const today=getTodayStr();
  const followupState=(lead:FollowupLead)=>leadTaskState(lead.status,lead.next_followup_date,today);
  const owners=[...new Set(leads.map(lead=>lead.assigned_to).filter((owner):owner is string=>typeof owner==='string'&&owner.length>0))].sort();
  const ownerFilter=owners.includes(assignee)?assignee:'';
  const visible=leads.filter(lead=>(!ownerFilter||lead.assigned_to===ownerFilter)&&(taskStatus==='all'||followupState(lead)===taskStatus));
  const activeDraft=!loading&&!loadError?visible.find(lead=>lead.id===draftLead):undefined;
  const draftCompany=workspace?workspace.company:'alislah';
  const draft=activeDraft&&draftCompany
    ?followupNotificationDraft(draftCompany,activeDraft.id,followupState(activeDraft),activeDraft.next_followup_date??null,'en')
    :null;
  const showDraft=(lead:FollowupLead)=>Boolean(draftCompany)&&['pending','in-progress','overdue'].includes(followupState(lead));
  const recordedCallTime=(lead:FollowupLead)=>{
    const timestamp=lead.latestLog?.created_at;
    return typeof timestamp==='string'&&Number.isFinite(Date.parse(timestamp))
      ?<time className="text-xs" dateTime={timestamp}>{new Date(timestamp).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})}</time>
      :null;
  };

  return (
    <div className="w-full flex flex-col min-h-full bg-surface-gray-50 pb-20 font-sans relative">
      {loadError&&<p role="alert" className="p-4 text-ink-red-700">{loadError}</p>}
      {messageLead&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><section role="dialog" aria-modal="true" aria-label="WhatsApp follow-up" className="w-full max-w-lg rounded-2xl bg-surface-white p-5 shadow-xl"><h2 className="font-bold">WhatsApp · {messageLead.name}</h2><p className="my-2 text-sm">Official WhatsApp API</p><textarea className="w-full rounded-lg border p-3 bg-surface-white" aria-label="Follow-up message" rows={5} maxLength={1900} value={messageText} disabled={messageBusy} onChange={e=>setMessageText(e.target.value)}/>{messageError&&<p role="alert" className="my-3 text-ink-red-700">{messageError}</p>}<div className="mt-4 flex justify-end gap-4"><button disabled={messageBusy} onClick={()=>setMessageLead(null)}>Cancel</button><button className="rounded-lg bg-emerald-700 px-4 py-2 text-white" disabled={Boolean(workspace?.readOnly)||messageBusy||!messageText.trim()} onClick={()=>void sendMessage()}>{messageBusy?'Sending…':'Send via WhatsApp API'}</button></div></section></div>}

      

      {/* Header */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-ink-orange-700 text-xs print:text-[10px] uppercase font-black tracking-widest mb-0.5">Scheduled Call CRM</p>
                <h1 className="text-xl font-black text-ink-gray-800 flex items-center gap-2">
                    {teamView?'Team Tasks':'Follow-ups'} <span className="text-ink-orange-700">({selectedCountry})</span>
                    <span className="bg-surface-orange-100 text-ink-orange-700 px-2.5 py-0.5 rounded-full text-xs font-bold">{totalCount}</span>
                </h1>
            </div>

            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input
                    type="text"
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search name, mobile..."
                    className="w-full sm:w-56 border bg-surface-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500 shadow-sm transition-all"
                />

                <button onClick={fetchFollowUps} className="bg-slate-900 hover:bg-black text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition whitespace-nowrap cursor-pointer">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
          <label>Task status on this page{' '}<select className="rounded border bg-surface-white p-2" value={taskStatus}
            onChange={event=>{setTaskStatus(event.target.value as typeof taskStatus);setDraftLead(null);}}>
            <option value="all">All statuses</option>
            {(['pending','in-progress','overdue','completed'] as const).map(state=><option key={state} value={state}>{taskLabels[state].en}</option>)}
          </select></label>
          {teamView&&<label>Assigned staff on this page{' '}<select className="rounded border bg-surface-white p-2" value={ownerFilter}
            onChange={event=>{setAssignee(event.target.value);setDraftLead(null);}}>
            <option value="">All staff</option>{owners.map(owner=><option key={owner}>{owner}</option>)}
          </select></label>}
        </div>
        {draft&&<div key={draft.key} className="mb-3 rounded border bg-surface-white p-3">
          <label className="block text-sm font-semibold">{draft.audience==='management'?'Management review draft':'Assigned staff draft'}
            <textarea readOnly value={draft.body} rows={3} className="mt-1 block w-full rounded border p-2 font-normal"/>
          </label>
          <button type="button" onClick={()=>setDraftLead(null)} className="mt-2 text-sm underline">Close draft</button>
        </div>}

        {/* ৩. ডেডিকেটেড ফিল্টার কাউন্টার ট্যাব */}
        <div className="flex flex-wrap gap-2.5 mb-6 border-b border-line-gray-200 pb-3">
          {[
            { id: "Today", label: "🔥 Today's Calls", count: tabCounts.today, color: "text-ink-orange-600" },
            { id: "Overdue", label: "🚨 Missed / Overdue", count: tabCounts.overdue, color: "text-ink-red-600" },
            { id: "Upcoming", label: "⏳ Upcoming", count: tabCounts.upcoming, color: "text-ink-blue-600" },
            { id: "All", label: "📅 All Follow-ups", count: tabCounts.all, color: "text-ink-gray-600" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => { setFilterDate(tab.id); setPage(0); }}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                filterDate === tab.id
                  ? 'bg-action-orange-500 text-white shadow-md shadow-line-orange-200 scale-105'
                  : 'bg-surface-white text-ink-gray-700 hover:bg-surface-gray-100 border border-line-gray-200 shadow-sm'
              }`}
            >
              {tab.label}
              <span className={`px-2 py-0.5 rounded-full text-xs print:text-[10px] font-black ${
                filterDate === tab.id
                  ? 'bg-surface-white text-ink-orange-600'
                  : 'bg-surface-gray-100 ' + tab.color
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* 🚀 মোবাইল ফ্রেন্ডলি ও কালারফুল স্মার্ট কল মডাল */}
        {isCallModalOpen && activeCallLead && (
            <div className={styles.backdrop}>
                <div role="dialog" aria-modal="true" aria-label="Call outcome" className={styles.dialog}>

                    {/* হেডার */}
                    <div className={styles.header}>
                        <div className="flex justify-between items-center w-full">
                            <div className={styles.heading}><span className={styles.headingIcon}><PhoneCall size={21} strokeWidth={1.8} /></span><h3>Call outcome</h3></div>
                            <button aria-label="Close" onClick={() => {handleStopCall();setIsCallModalOpen(false);}} className="p-2 bg-white/20 hover:bg-white/30 rounded-full transition active:scale-90 cursor-pointer">
                              <X size={20}/>
                            </button>
                        </div>
                    </div>

                    {/* স্ক্রোলিং ফর্ম বডি */}
                    <form onSubmit={handleSaveFeedback} className={styles.form}>
                        <div className={styles.followupTimer}>
                            <div className={`flex flex-col items-center justify-center w-full rounded-xl border p-3 transition-all duration-300 shadow-inner ${isTimerRunning ? 'border-red-500 bg-surface-red-50 text-ink-red-600 animate-pulse shadow-line-red-200' : 'border-line-orange-100 bg-surface-orange-50 text-ink-orange-500 shadow-line-orange-100'}`}>
                                <Timer size={22} className="mb-0.5 opacity-80" />
                                <span className="text-2xl sm:text-3xl font-black font-mono">{formatTime(callTimer)}</span>
                                <span className="text-xs print:text-[8px] sm:text-[9px] font-black uppercase tracking-widest opacity-70 mt-0.5">
                                  {isTimerRunning ? "Elapsed time" : "Elapsed time"}
                                </span>
                            </div>
                        </div>


                        <div className="flex gap-2">
                            {!isTimerRunning ? (
                                <button type="button" disabled={workspace?.readOnly} onClick={handleStartCall} className="w-full bg-gradient-to-r from-action-emerald-500 to-action-green-600 text-white py-3.5 sm:py-4 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer">
                                    <PhoneCall size={18}/> Start call
                                </button>
                            ) : (
                                <button type="button" onClick={handleStopCall} className="w-full bg-gradient-to-r from-action-rose-500 to-action-red-600 text-white py-3.5 sm:py-4 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-lg shadow-red-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer">
                                    <PhoneForwarded size={18}/> Stop timer
                                </button>
                            )}
                        </div>

                        <div className="space-y-1">
                            <label className={styles.label}>Outcome</label>
                            <select required aria-label="Call outcome" value={callStatus} onChange={(e) => setCallStatus(e.target.value)}  className={styles.input}>
                                <option value="" disabled>ফলাফল নির্বাচন করুন</option>
                                <option value="Talked Successfully">কথা হয়েছে</option>
                                <option value="Busy">ব্যস্ত</option>
                                <option value="Wrong Number">ভুল নম্বর</option>
                                <option value="Interested">আগ্রহী</option>
                                <option value="Will Visit Office">অফিসে আসবে</option>
                                <option value="No Answer">ধরেনি</option>
                                <option value="Call Later">পরে কথা বলবে</option>
                                <option value="Not Interested">আগ্রহী নয়</option>
                            </select>
                        </div>

                        {callStatus === "Will Visit Office" && (
                          <div className="bg-surface-amber-50 p-4 rounded-2xl border-2 border-line-amber-200 animate-in fade-in space-y-1">
                            <label className={styles.label}>
                              <Calendar size={13} /> Office visit date
                            </label>
                            <input
                              type="date"
                              required
                              value={visitDate}
                              onChange={(e) => setVisitDate(e.target.value)}
                               className={styles.input}
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                            <label className={styles.label}>Next follow-up</label>
                            <input type="date" value={followupDate} onChange={(e) => setFollowupDate(e.target.value)}  className={styles.input} />
                        </div>

                        <div className="space-y-1.5">
                            <label className={styles.label}>Notes</label>
                            <textarea rows={3} value={callNote} onChange={(e) => setCallNote(e.target.value)} placeholder="Add a brief summary of the conversation…"  className={styles.input} />


                        </div>

                        <div className="pt-3 pb-1">
                          <button disabled={Boolean(workspace?.readOnly)||isSavingFeedback || isTimerRunning || !callStatus || updatingFollowups.includes(activeCallLead.id)} type="submit" className={styles.save}>
                              {isSavingFeedback ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save outcome
                          </button>
                        </div>
                    </form>
                </div>
            </div>
        )}

        {/* মেইন টেবিল */}
        {loadError ? null : loading ? (
             <div className="text-center py-20 text-ink-gray-600 font-bold animate-pulse">FINDING SCHEDULED CALLS...</div>
        ) : visible.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-surface-white rounded-3xl border">
                <span className="text-5xl">🎉</span>
                <p className="text-ink-gray-500 font-bold text-lg uppercase">No matching follow-ups on this page</p>
            </div>
        ) : (
          <>
            <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-surface-gray-50 text-ink-gray-600 font-bold border-b text-xs print:text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Schedule Status</th>
                            <th className="px-6 py-4">Last Note / Call</th>
                            <th className="px-6 py-4 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line-gray-100">
                        {visible.map((item) => (
                            <tr key={item.id} className="hover:bg-surface-orange-50/40 transition relative group">
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-1">
                                        <span className="font-extrabold text-ink-gray-800 uppercase">{item.name}</span>
                                        <span className="text-xs text-ink-blue-700 font-mono font-bold">{item.mobile}</span>
                                        <span className="text-xs print:text-[10px] text-ink-gray-600 font-bold">Assigned: {item.assigned_to} • 🌍 {item.target_country || 'Saudi Arabia'}</span>
                                        <span className="text-xs">{taskLabels[followupState(item)].en} · {priorityLabels[taskPriority(followupState(item),item.next_followup_date,today)].en}</span>
                                        {showDraft(item)&&<button type="button" className="text-xs underline" onClick={()=>setDraftLead(item.id)}>{followupState(item)==='overdue'?'Prepare escalation':'Prepare reminder'}</button>}
                                    </div>
                                </td>

                                <td className="px-6 py-4">
                                    {editingId === item.id ? (
                                        <input
                                            type="date"
                                            value={editDate}
                                            onChange={(e) => setEditDate(e.target.value)}
                                            className="border-2 border-line-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none focus:border-orange-500"
                                        />
                                    ) : (
                                        <div className="flex flex-col gap-1 items-start">
                                            <span className="font-black text-ink-slate-800">
                                                📅 {new Date(item.next_followup_date||'').toLocaleDateString('en-GB')}
                                            </span>
                                            {getFollowupBadge(item.next_followup_date||'')}
                                        </div>
                                    )}
                                </td>

                                <td className="px-6 py-4">
                                    {editingId === item.id && item.latestLog ? (
                                        <div className="flex flex-col gap-2">
                                            <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="border-2 border-line-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none">
                                                <option value="Talked Successfully">Talked Successfully</option>
                                                <option value="Interested">Interested (Hot)</option>
                                                <option value="Will Visit Office">Will Visit Office</option>
                                                <option value="No Answer">No Answer / Did not pick up</option>
                                                <option value="Busy">ব্যস্ত</option>
                                                <option value="Wrong Number">ভুল নম্বর</option>
                                                <option value="Call Later">Call Later</option>
                                                <option value="Not Interested">Not Interested</option>
                                            </select>
                                            <input type="text" value={editNote} onChange={(e) => setEditNote(e.target.value)} className="border-2 border-line-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none w-[200px]" placeholder="Edit note..." />
                                        </div>
                                    ) : item.latestLog ? (
                                        <div className="flex flex-col gap-1 text-xs">
                                            <span className="font-bold text-ink-slate-700">Call: {item.latestLog.call_status}</span>
                                            {recordedCallTime(item)}
                                            {item.latestLog.note && <span className="text-ink-slate-500 truncate max-w-[220px]" title={item.latestLog.note}>📝 {item.latestLog.note}</span>}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-ink-slate-600 font-medium">No previous calls</span>
                                    )}
                                </td>

                                <td className="px-6 py-4 text-center">
                                    {editingId === item.id ? (
                                        <div className="flex justify-center gap-2">
                                            <button disabled={Boolean(workspace?.readOnly)||isSavingEdit} onClick={() => void saveEditing(item.id)} className="bg-action-emerald-500 hover:bg-action-emerald-600 text-white p-2 rounded-lg shadow-sm transition active:scale-95">
                                                {isSavingEdit ? <Loader2 size={16} className="animate-spin"/> : <Check size={16}/>}
                                            </button>
                                            <button onClick={cancelEditing} className="bg-surface-red-50 text-ink-red-700 hover:bg-surface-red-100 p-2 rounded-lg transition active:scale-95">
                                                <X size={16}/>
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex justify-center gap-2 items-center">
                                            <button onClick={() => openCallModal(item)} className="bg-action-orange-500 hover:bg-action-orange-600 text-white px-3.5 py-1.5 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest shadow-md transition flex items-center gap-1.5 active:scale-95 cursor-pointer">
                                                <PhoneCall size={12}/> Call
                                            </button>

                                            <button onClick={() => openMessage(item)} className="w-8 h-8 flex items-center justify-center bg-surface-green-50 text-[#25D366] border border-line-green-200 rounded-xl hover:bg-surface-green-100 transition shadow-sm" title="Message on WhatsApp">
                                                💬
                                            </button>

                                            <button onClick={() => startEditing(item)} className="p-1.5 bg-surface-gray-100 hover:bg-surface-blue-100 text-ink-gray-500 hover:text-ink-blue-600 rounded-xl transition opacity-0 group-hover:opacity-100 cursor-pointer" title="Edit Date/Status">
                                                <Edit2 size={14}/>
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Mobile Cards View */}
            <div className="md:hidden space-y-4">
                {visible.map((item) => (
                    <div className="bg-surface-white p-5 rounded-3xl shadow-sm border border-line-orange-100 relative" key={item.id}>
                        <div className="flex justify-between items-start mb-3 border-b border-dashed border-line-gray-200 pb-3">
                            <div>
                                <h3 className="font-black text-ink-gray-800 uppercase text-base">{item.name}</h3>
                                <p className="text-ink-blue-700 font-mono font-bold text-xs mt-0.5">{item.mobile}</p>
                            </div>
                            <div>{getFollowupBadge(item.next_followup_date||'')}</div>
                        </div>
                        <p className="mb-2 text-xs">{item.assigned_to||'Unassigned'} · {taskLabels[followupState(item)].en} · {priorityLabels[taskPriority(followupState(item),item.next_followup_date,today)].en}</p>
                        {showDraft(item)&&<button type="button" className="mb-2 text-xs underline" onClick={()=>setDraftLead(item.id)}>{followupState(item)==='overdue'?'Prepare escalation':'Prepare reminder'}</button>}

                        {item.latestLog && (
                            <div className="mb-4 text-xs font-medium bg-surface-slate-50 p-3 rounded-2xl border border-line-slate-100">
                                <p className="font-bold text-ink-slate-700 mb-0.5">Last Call: {item.latestLog.call_status}</p>
                                {recordedCallTime(item)}
                                {item.latestLog.note && <p className="text-ink-slate-500">📝 {item.latestLog.note}</p>}
                            </div>
                        )}

                        <div className="grid grid-cols-[2fr_1fr] gap-2">
                            <button onClick={() => openCallModal(item)} className="bg-action-orange-500 text-white py-3 rounded-2xl text-center text-xs font-black shadow-md flex justify-center items-center gap-2 active:scale-95 transition">
                                <PhoneCall size={14}/> CALL NOW
                            </button>
                            <button onClick={() => openMessage(item)} className="bg-[#087f5b] text-white py-3 rounded-2xl text-center text-xs font-black shadow-md flex justify-center items-center gap-1.5 active:scale-95 transition">
                                💬 Message
                            </button>
                        </div>
                    </div>
                ))}
            </div>
          </>
        )}
      </div>
      {workspace&&!loading&&!loadError&&<nav aria-label="Follow-up pages" className="flex justify-center items-center gap-4 p-5"><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(totalCount/30))}</span><button disabled={(page+1)*30>=totalCount} onClick={()=>setPage(p=>p+1)}>Next</button></nav>}
    </div>
  );
}
