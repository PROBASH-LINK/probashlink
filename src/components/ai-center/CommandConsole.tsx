'use client';
import {companyLabels} from '@/lib/companies/catalog';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { ArrowRight, ArrowUpRight, Bot, CalendarClock, Check, CheckCheck, ChevronRight, CircleAlert, Clock3, FileCheck2, ListTodo, LoaderCircle, MessageSquareText, Mic, MicOff, Plus, Send, ShieldCheck, Sparkles, Users } from 'lucide-react';
import type { CommandAction, CommandApproval, CommandHandoff, CommandReply, CommandResult, CommandTurn } from '@/lib/ai-center/command-types';
import { normalizePassportNumber } from '@/lib/tools/passport';
import { aiRequest } from './client';
import css from './command.module.css';

type DisplayTurn = CommandTurn & { id: string; response?: CommandReply };
type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechRecognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type SpeechConstructor = new () => SpeechRecognition;

const starters = [
  { icon: Sparkles, label: 'আজকের সারাংশ', hint: 'Business overview', text: 'আজকের ব্যবসার সারাংশ দেখান।' },
  { icon: CalendarClock, label: 'বাকি follow-up', hint: 'Follow-up priorities', text: 'আজ কোন লিডে follow-up দরকার?' },
  { icon: Users, label: 'স্টাফের কাজ', hint: 'Team workload', text: 'কোন স্টাফের কাজ বাকি আছে?' },
  { icon: MessageSquareText, label: 'Lead ও Chat রিপোর্ট', hint: 'Waiting replies & delivery', text: 'Lead ও chat রিপোর্ট দেখান: কোন customer message-এর উত্তর বাকি, ৩০ মিনিট হয়েছে কি না, এবং কোনো provider failure আছে কি না।' },
  { icon: ShieldCheck, label: 'Lead ও Chat-এর নিয়ম', hint: 'Ownership & AI fallback', text: 'Lead-এর স্থায়ী দায়িত্ব, ৩০ মিনিটের AI fallback ও official welcome-এর নিয়ম এবং অনুমোদন দিয়ে কী কাজ করা যায় দেখান।' },
  { icon: FileCheck2, label: 'পাসপোর্টের অগ্রগতি', hint: 'Processing status', text: 'কোন পাসপোর্টের কাজ আটকে আছে?' },
  { icon: MessageSquareText, label: 'চাকরি ও অফার', hint: 'Approved offers', text: 'বর্তমানে কী কী চাকরি ও অফার আছে?' },
  { icon: FileCheck2, label: 'Passport Summary টুল', hint: 'Tools · internal summary', text: 'আমার passport number [এখানে সঠিক নম্বর লিখুন]। Passport Summary টুল খুলুন।' },
];
const noSubscription = () => () => {};
function speechConstructor(): SpeechConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const browser = window as typeof window & { SpeechRecognition?: SpeechConstructor; webkitSpeechRecognition?: SpeechConstructor };
  return browser.SpeechRecognition || browser.webkitSpeechRecognition;
}
function checkedTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'সময় পাওয়া যায়নি' : date.toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
function localHref(href: string) { const value=href.replace(/^\/management\/companies(?=\/)/,'/management/agencies'); return /^\/(?:management\/(?:dashboard|agencies\/(?:thawabet|srp|mahmuda|ayman))|admin\/ai)(?:[/?#]|$)/.test(value) ? value : null; }
function recentHistory(turns: DisplayTurn[], messageLength: number): CommandTurn[] {
  const history = turns.slice(-12).map(({ role, text }) => ({ role, text }));
  let length = history.reduce((total, turn) => total + turn.text.length, messageLength);
  while (history.length && length > 24_000) {
    length -= history[0].text.length + history[1].text.length;
    history.splice(0, 2);
  }
  return history;
}
function resultLabel(status: string) {
  const labels: Record<string, string> = { draft: 'খসড়া · Draft', queued: 'সারিতে আছে · Queued', processing: 'প্রক্রিয়াধীন · Processing', sending: 'পাঠানো হচ্ছে · Sending', accepted: 'Provider গ্রহণ করেছে · Accepted', sent: 'পাঠানো হয়েছে · Sent', delivered: 'পৌঁছেছে · Delivered', read: 'পড়া হয়েছে · Read', saved: 'সংরক্ষিত · Saved', unchanged: 'আগেই সংরক্ষিত · Unchanged', updated: 'হালনাগাদ · Updated', review: 'যাচাই প্রয়োজন · Review', needs_review: 'যাচাই প্রয়োজন · Review', template_required: 'Template প্রয়োজন', unknown: 'ফল নিশ্চিত হয়নি · Unknown', failed: 'সম্পন্ন হয়নি · Failed' };
  return labels[status.toLowerCase()] || status;
}

function ActionReview({ action, approval, blocked, onBusyChange, request = aiRequest, chatHref = "/management/dashboard/whatsapp-chat" }: { action: CommandAction; approval: CommandApproval; blocked: boolean; onBusyChange: (busy: boolean) => void; request?:typeof aiRequest; chatHref?:string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CommandResult | null>(null);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const locked = Boolean(result && (result.success || /^(queued|accepted|processing|sending|sent|delivered|read|review|needs_review|unknown|template_required)$/i.test(result.status)));

  async function execute() {
    if (lock.current || locked || blocked) return;
    if (Date.parse(approval.expiresAt) <= Date.now()) { setError('খসড়ার মেয়াদ শেষ হয়েছে। নতুন করে কমান্ড দিয়ে খসড়া তৈরি করুন।'); return; }
    lock.current = true; setBusy(true); onBusyChange(true); setError('');
    try { setResult(await request<CommandResult>('command-action', 'POST', { action, requestId: approval.requestId, approvalToken: approval.token })); }
    catch (issue) { setError(issue instanceof Error ? issue.message : 'কাজটির ফল পাওয়া যায়নি। একই অনুরোধ দিয়ে আবার যাচাই করুন।'); }
    finally { lock.current = false; setBusy(false); onBusyChange(false); }
  }

  return <section className={css.actionCard} aria-label="প্রস্তাবিত কাজ পর্যালোচনা">
    <div className={css.actionHeading}><span className={css.actionIcon}>{action.kind === 'followup' ? <CalendarClock size={19} /> : action.kind === 'chat_fallback' ? <ShieldCheck size={18} /> : <Send size={18} />}</span><div><span className={css.eyebrow}>REVIEW ACTION</span><h4>{action.kind === 'followup' ? 'Follow-up নির্ধারণ' : action.kind === 'chat_fallback' ? 'AI fallback নিয়ন্ত্রণ' : 'WhatsApp বার্তার খসড়া'}</h4></div><span className={css.draftBadge}>{result ? resultLabel(result.status) : 'খসড়া · Draft'}</span></div>
    <dl className={css.actionFacts}>
      {action.kind === 'followup' ? <>
        <div><dt>লিড</dt><dd>{action.leadName} <span>#{action.leadId}</span></dd></div>
        <div><dt>দায়িত্বে</dt><dd>{action.assignedTo}</dd></div>
        <div><dt>বর্তমান তারিখ</dt><dd>{action.currentDate || 'নির্ধারিত নেই'}</dd></div>
        <div><dt>প্রস্তাবিত তারিখ</dt><dd>{action.nextDate}</dd></div>
      </> : action.kind === 'chat_fallback' ? <>
        <div><dt>কথোপকথন</dt><dd>{action.contactName} <span>Lead #{action.leadId}</span></dd></div>
        <div><dt>স্থায়ী দায়িত্বে</dt><dd>{action.assignedTo}</dd></div>
        <div><dt>বর্তমান AI fallback</dt><dd>{action.currentPaused ? 'বন্ধ' : 'চালু'}</dd></div>
        <div><dt>প্রস্তাবিত AI fallback</dt><dd>{action.nextPaused ? 'বন্ধ করুন' : 'পরবর্তী নতুন customer message-এর জন্য চালু করুন'}</dd></div>
      </> : <>
        <div><dt>প্রাপক</dt><dd>{action.contactName}</dd></div>
        <div><dt>WhatsApp</dt><dd dir="ltr">{action.to}</dd></div>
      </>}
    </dl>
    {action.kind === 'whatsapp' && <div className={css.messageDraft}><span>যে বার্তাটি পাঠানো হবে</span><p>{action.text}</p></div>}
    <p className={css.actionReason}>{action.reason}</p>
    {result && <div className={css.actionResult} data-success={result.success} role="status">{result.success ? <CheckCheck size={17} /> : <CircleAlert size={17} />}<div><strong>{resultLabel(result.status)}</strong><p>{result.message}</p>{result.reference && <small>Reference: {result.reference}</small>}</div></div>}
    {error && <p className={css.error} role="alert"><CircleAlert size={17} />{error}</p>}
    {!locked && <div className={css.actionFooter}><small>{action.kind === 'whatsapp' ? 'অনুমোদনে উপরের নম্বরে এই বার্তাটি পাঠানো হবে।' : action.kind === 'chat_fallback' ? 'শুধু এই কথোপকথনের ৩০ মিনিটের AI সহায়তা বদলাবে। স্থায়ী দায়িত্বপ্রাপ্ত স্টাফ অপরিবর্তিত থাকবে।' : 'অনুমোদনে এই লিডের সংরক্ষিত follow-up তারিখ বদলাবে।'}</small><button className={css.primary} disabled={busy || blocked} onClick={execute}>{busy ? <LoaderCircle className={css.spin} size={16} /> : <Check size={16} />}{busy ? 'ফল যাচাই হচ্ছে…' : action.kind === 'whatsapp' ? 'পর্যালোচনা করে পাঠান' : 'পর্যালোচনা করে সংরক্ষণ'}</button></div>}
    {result && /^(unknown|template_required|review|needs_review)$/i.test(result.status) && <Link className={css.reviewLink} href={chatHref}>Live Chat-এ অবস্থা যাচাই করুন <ArrowUpRight size={14} /></Link>}
    {action.kind === 'whatsapp' && <p className={css.deliveryNote}>Sent / Accepted এবং Delivered / Read পৃথক অবস্থা। ফলাফলে পাওয়া অবস্থাই দেখানো হচ্ছে।</p>}
  </section>;
}

function ToolHandoff({ handoff }: { handoff: CommandHandoff }) {
  const router = useRouter();
  const [error, setError] = useState('');
  if (handoff.kind !== 'passport-summary') return null;
  function openTool() {
    try {
      const passportNumber = normalizePassportNumber(handoff.passportNumber);
      // Short-lived prefill only. The destination repeats its authenticated search.
      sessionStorage.setItem('alislah:tools:passport-prefill', JSON.stringify({ passportNumber, createdAt: new Date().toISOString() }));
      router.push('/management/dashboard/tools/fit-card');
    } catch { setError('টুলে নম্বরটি নেওয়া যায়নি। Tools খুলে passport number লিখে Search করুন।'); }
  }
  return <section className={css.actionCard} aria-label="Passport Summary টুল খুলুন">
    <div className={css.actionHeading}><span className={css.actionIcon}><FileCheck2 size={19} /></span><div><span className={css.eyebrow}>OPEN TOOL</span><h4>Passport Summary</h4></div></div>
    <p className={css.actionReason}>পাসপোর্ট: <span dir="ltr">{handoff.passportNumber}</span>। টুলে গিয়ে Search করলে বর্তমান অনুমতিপ্রাপ্ত তথ্য আবার যাচাই হবে।</p>
    <div className={css.actionFooter}><small>এটি অফিসের রেকর্ডের সারাংশ। Wafid যাচাই ও মেডিকেল সনদ পৃথক বিষয়।</small><button type="button" className={css.primary} onClick={openTool}>Passport Summary খুলুন <ArrowUpRight size={16} /></button></div>
    {error && <p className={css.error} role="alert"><CircleAlert size={17} />{error}</p>}
  </section>;
}

export default function CommandConsole({request=aiRequest,company='alislah',onMedicalRefresh}:{request?:typeof aiRequest;company?:import('@/lib/companies/catalog').CompanyId;onMedicalRefresh?:(token:string)=>void}) {
  const assistant=`${companyLabels[company]} Assistant`;
  const chatHref=company==='alislah'?'/management/dashboard/whatsapp-chat':`/management/agencies/${company}?module=leads`;
  const teachHref=`/admin/ai/control?company=${company}`;
  const [turns, setTurns] = useState<DisplayTurn[]>([]);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const busy = Boolean(pending);
  const lock = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const recognition = useRef<SpeechRecognition | null>(null);
  const hasSpeech = useSyncExternalStore(noSubscription, () => Boolean(speechConstructor()), () => false);
  const latest = [...turns].reverse().find(turn => turn.response)?.response;

  useEffect(() => { if (turns.length || pending) end.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' }); }, [turns.length, pending]);
  useEffect(() => () => {
    if (recognition.current) { recognition.current.onend = null; recognition.current.onerror = null; recognition.current.onresult = null; recognition.current.abort(); }
  }, []);

  function choose(text: string) { setMessage(text.slice(0, 4000)); setError(''); input.current?.focus(); }
  async function ask(event: FormEvent) {
    event.preventDefault();
    const text = message.trim();
    if (!text || lock.current || listening) return;
    lock.current = true; setPending(text); setError('');
    try {
      const response = await request<CommandReply>('command', 'POST', { message: text, history: recentHistory(turns, text.length) });
      if (response.medicalCheck || response.medicalCheckState) onMedicalRefresh?.(response.medicalCheck?.requestId ?? response.checkedAt);
      setTurns(previous => [...previous, { id: crypto.randomUUID(), role: 'user', text }, { id: crypto.randomUUID(), role: 'ai', text: response.reply, response }]);
      setMessage('');
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।'); }
    finally { lock.current = false; setPending(''); requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }
  }
  function toggleDictation() {
    if (recognition.current) { recognition.current.stop(); return; }
    const Speech = speechConstructor();
    if (!Speech) return;
    const session = new Speech();
    session.lang = 'bn-BD'; session.interimResults = false; session.continuous = false;
    session.onresult = event => {
      const text = Array.from(event.results).map(result => result[0]?.transcript || '').join(' ').trim();
      if (text) setMessage(previous => `${previous.trim()} ${text}`.trim().slice(0, 4000));
    };
    session.onerror = event => setSpeechError(event.error === 'not-allowed' ? 'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। লিখে প্রশ্ন করতে পারেন।' : event.error === 'no-speech' ? 'কথা শোনা যায়নি। আবার বলুন অথবা লিখুন।' : 'ভয়েস ইনপুট কাজ করেনি। লিখে প্রশ্ন করতে পারেন।');
    session.onend = () => { setListening(false); recognition.current = null; input.current?.focus(); };
    recognition.current = session; setSpeechError('');
    try { session.start(); setListening(true); } catch { recognition.current = null; setListening(false); setSpeechError('ভয়েস ইনপুট শুরু হয়নি। লিখে প্রশ্ন করতে পারেন।'); }
  }

  return <div className={css.console}>
    <section className={css.hero}>
      <div><span className={css.eyebrow}><Sparkles size={14} /> YOUR BUSINESS, IN FOCUS</span><h2>আপনার ব্যবসা,<br /><em>এক কথোপকথনে।</em></h2><p>বাংলায় বা English-এ প্রশ্ন করুন। বর্তমান রেকর্ড থেকে বুঝুন, পরের কাজ ঠিক করুন।</p></div>
      <div className={css.heroNote}><span><ShieldCheck size={18} /> আপনার নিয়ন্ত্রণে</span><p>তথ্য দেখুন → খসড়া পর্যালোচনা করুন → কাজ অনুমোদন করুন</p><Link href={teachHref}>ব্যবসার তথ্য শেখান <ArrowUpRight size={15} /></Link></div>
    </section>
    <div className={css.workspace}>
      <section className={css.chat} aria-label="Business assistant">
        <header className={css.chatHeader}><div className={css.assistantMark}><Bot size={23} /></div><div><h3>{assistant}</h3><p>কাজের উত্তর, উৎসসহ <span>· Business assistant</span></p></div><button className={css.newChat} aria-label="নতুন আলোচনা শুরু করুন" disabled={busy || actionBusy || listening || !turns.length} onClick={() => { setTurns([]); setMessage(''); setError(''); setSpeechError(''); input.current?.focus(); }}><Plus size={16} /><span>নতুন আলোচনা</span></button></header>
        <div className={css.transcript} role="log" aria-label="কথোপকথন" aria-live="polite" aria-relevant="additions text" aria-busy={busy}>
          {!turns.length && !busy && <div className={css.welcome}><span className={css.welcomeMark}><Sparkles size={25} /></span><h3>আজ কোন কাজটি বুঝতে চান?</h3><p>একটি বিষয় বেছে নিন, অথবা নিজের ভাষায় লিখুন।</p><div className={css.starters}>{starters.filter(item=>company==='alislah'||!['Passport Summary টুল','Lead ও Chat-এর নিয়ম'].includes(item.label)).map(({ icon: Icon, label, hint, text }) => <button key={label} onClick={() => choose(company==='thawabet'&&label==='Lead ও Chat রিপোর্ট'?'Thawabet-এর সাম্প্রতিক chat, unread ও staff pause-এর রিপোর্ট দেখান।':text)}><Icon size={18} /><span>{label}<small>{hint}</small></span><ArrowRight size={15} /></button>)}</div></div>}
          {turns.map(turn => <article key={turn.id} className={css.turn} data-role={turn.role}><div className={css.turnIdentity}>{turn.role === 'ai' ? <Bot size={15} /> : null}<strong>{turn.role === 'user' ? 'আপনি' : assistant}</strong>{turn.response && <span>{turn.response.mode === 'draft' ? 'খসড়া প্রস্তুত' : turn.response.mode === 'clarification' ? 'আরও তথ্য প্রয়োজন' : 'তথ্যভিত্তিক উত্তর'}</span>}</div><p className={css.answer}>{turn.text}</p>
            {turn.response && <>
              {turn.response.sources.length > 0 && <div className={css.sources}><span>তথ্যের উৎস</span>{turn.response.sources.map((source, index) => { const href = localHref(source.href); return href ? <Link key={`${source.label}-${index}`} href={href} title={source.detail}><FileCheck2 size={13} />{source.label}<ArrowUpRight size={12} /></Link> : <span key={`${source.label}-${index}`} title={source.detail}>{source.label}</span>; })}</div>}
              <small className={css.checkedAt}><Clock3 size={12} />{checkedTime(turn.response.checkedAt)} · ঢাকা সময়</small>
              {turn.response.action && turn.response.approval && <ActionReview action={turn.response.action} approval={turn.response.approval} blocked={actionBusy} onBusyChange={setActionBusy} request={request} chatHref={chatHref} />}
              {turn.response.handoff && <ToolHandoff handoff={turn.response.handoff} />}
              {Boolean(turn.response.suggestions?.length) && <div className={css.suggestions}>{turn.response.suggestions!.slice(0, 3).map(suggestion => <button key={suggestion} disabled={busy} onClick={() => choose(suggestion)}>{suggestion}<ChevronRight size={13} /></button>)}</div>}
            </>}
          </article>)}
          {busy && <><article className={css.turn} data-role="user"><div className={css.turnIdentity}><strong>আপনি</strong></div><p className={css.answer}>{pending}</p></article><div className={css.thinking} role="status"><LoaderCircle className={css.spin} size={17} />বর্তমান রেকর্ড যাচাই করে উত্তর সাজাচ্ছি…</div></>}
          <div ref={end} />
        </div>
        <form className={css.composer} onSubmit={ask}>
          {error && <p className={css.error} role="alert"><CircleAlert size={17} />{error}</p>}
          {speechError && <p className={css.error} role="alert"><MicOff size={17} />{speechError}</p>}
          <label htmlFor="business-command" className={css.composerLabel}>আপনার প্রশ্ন বা কাজ লিখুন</label>
          <div className={css.inputWrap}><textarea ref={input} id="business-command" value={message} onChange={event => setMessage(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={4000} rows={3} disabled={busy || listening} placeholder="যেমন: আজ কার সঙ্গে যোগাযোগ করা দরকার?" /><div className={css.composerActions}>{hasSpeech && <button type="button" className={css.voice} data-listening={listening} disabled={busy} onClick={toggleDictation} aria-pressed={listening} aria-label={listening ? 'ভয়েস ইনপুট থামান' : 'বাংলায় বলে লিখুন'} title={listening ? 'থামান' : 'বাংলায় বলে লিখুন'}>{listening ? <MicOff size={18} /> : <Mic size={18} />}</button>}<button type="submit" className={css.send} disabled={busy || listening || !message.trim()} aria-label="প্রশ্ন পাঠান">{busy ? <LoaderCircle className={css.spin} size={18} /> : <ArrowRight size={20} />}</button></div></div>
          <div className={css.composerHint}><span>{listening ? 'শুনছি… কথা শেষ হলে লেখাটি দেখে পাঠান।' : 'বাংলা / English · প্রশ্ন পাঠাতে ⌘ / Ctrl + Enter'}</span><span>{message.length}/4000</span></div>
        </form>
      </section>
      <aside className={css.sidebar}>
        <section className={css.sidePanel}><span className={css.eyebrow}>FROM ANSWER TO ACTION</span><h3>পরের কাজটি পরিষ্কার হোক।</h3><ol className={css.steps}><li><span>01</span><div><strong>ব্যবসার অবস্থা বুঝুন</strong><p>লিড, স্টাফ ও chat-এর অপেক্ষমাণ উত্তর ও delivery রিপোর্ট দেখুন।</p></div></li><li><span>02</span><div><strong>প্রস্তাব পর্যালোচনা করুন</strong><p>Follow-up তারিখ, WhatsApp খসড়া বা অনুমোদিত action যাচাই করুন।</p></div></li><li><span>03</span><div><strong>ফলাফল দেখুন</strong><p>অনুমোদনের পর কাজটির প্রকৃত অবস্থা এখানে দেখুন। Lead-এর দায়িত্বপ্রাপ্ত স্টাফ স্থায়ী থাকবেন।</p></div></li></ol></section>
        <section className={css.quickLinks}><span className={css.eyebrow}>YOUR WORKSPACE</span><Link href={chatHref}><ListTodo size={17} /><span>আজকের কাজ<small>Lead Center</small></span><ChevronRight size={14} /></Link><Link href={chatHref}><MessageSquareText size={17} /><span>গ্রাহকের কথোপকথন<small>Live Chat</small></span><ChevronRight size={14} /></Link><Link href={teachHref}><ShieldCheck size={17} /><span>ব্যবসা শেখান<small>Knowledge & rules</small></span><ChevronRight size={14} /></Link></section>
        <div className={css.sessionNote}><Clock3 size={15} /><div><p>{latest ? <>সর্বশেষ তথ্য যাচাই<br /><strong>{checkedTime(latest.checkedAt)}</strong></> : 'প্রশ্নের উত্তর এলে তথ্যের উৎস ও যাচাইয়ের সময় দেখা যাবে।'}</p><p className={css.historyNote}>আলোচনাটি এই পেজে থাকে। পেজ ছাড়লে বা রিফ্রেশ করলে ইতিহাস থাকবে না।</p></div></div>
      </aside>
    </div>
  </div>;
}
