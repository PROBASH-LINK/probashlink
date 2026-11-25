'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import type {DocumentTaskView} from '@/lib/medical/document-types';
import {readableDate} from '../Dashboard';
import {localNumber,request,PartnerApiError,type Session} from '../partner-api';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import {medicalText} from '@/lib/medical/ui-preferences';
import {documentError,taskLabelPairs} from './document-ui';
import DocumentSlotPanel from './DocumentSlotPanel';
import {RefreshCw} from 'lucide-react';
import commandStyles from '../../document-workspace.module.css';
import Documents from '../../DocumentCommandPanels';
import type {Language,Order} from '../../medical-navigation';
import styles from '../partners.module.css';

function isException(task:DocumentTaskView) {
  return task.overdue || ['correction_required','adjustment_review'].includes(task.state) ||
    task.slots.some(s => ['rejected','replacement_required','quarantined','verification_pending'].includes(s.status));
}
export default function DocumentWorkspace({role,expiresAt,requestedOffer,camera=false,exceptions=false,command}:{
  role:'partner'|'manager';expiresAt:string;requestedOffer?:string;camera?:boolean;exceptions?:boolean;
  command?:{area:'requirements'|'verification';role:import('@/lib/medical/foundation').MedicalRole;lang:Language;orders:readonly Order[]};
}) {
  const prefs = useMedicalPreferences();
  const lang = command?.lang ?? prefs.lang;
  const t = medicalText(lang);
  const num = (value:number) => localNumber(value,lang);
  const [rows,setRows] = useState<DocumentTaskView[]|null>(null);
  const [selected,setSelected] = useState(requestedOffer ?? '');
  const [error,setError] = useState('');
  const [needCode,setNeedCode] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const epoch = useRef(0);
  const authorized = useRef(false);
  const clear = useCallback(() => {epoch.current++;setRows(null);setNotice('');},[]);
  const check = useCallback(async (reviewCode?:string,updated=false) => {
    const round = ++epoch.current;
    const t = medicalText(lang);
    if (document.hidden) return;
    setBusy(true);setError('');setNotice('');
    try {
      if (!authorized.current || reviewCode) await request({action:'document_access',...(reviewCode?{reviewCode}:{})});
      if (epoch.current !== round) return;
      authorized.current = true;
      const {tasks} = await request<{tasks:DocumentTaskView[]}>(role,'documents');
      const {session} = await request<{session:Session}>('session');
      if (epoch.current !== round) return;
      if (!session.active || session.role !== role || session.expiresAt !== expiresAt || Date.parse(expiresAt) <= Date.now()) throw new PartnerApiError(401,'session_required');
      setRows(tasks);setNeedCode(false);
      if (updated) setNotice(t('The current document status has been updated from the server.', 'সার্ভারে বর্তমান নথির অবস্থা হালনাগাদ হয়েছে।'));
    } catch(e) {
      if (epoch.current !== round) return;
      authorized.current = false;setRows(null);
      const scoped = role === 'manager' && e instanceof PartnerApiError && ['document_review_required','document_reviewer_code_invalid'].includes(e.code);
      setNeedCode(scoped);
      setError(scoped ? (reviewCode?t('The reviewer code did not match or has expired.', 'পর্যালোচকের কোড মেলেনি বা মেয়াদ শেষ হয়েছে।'):'') : documentError(e,lang));
    } finally {if (epoch.current === round) setBusy(false);}
  },[expiresAt,role,lang]);
  useEffect(() => {
    const initial = window.setTimeout(() => void check(),0);
    const visibility = () => {clear();if (!document.hidden) void check();};
    document.addEventListener('visibilitychange',visibility);
    const timer = window.setTimeout(clear,Math.max(0,Date.parse(expiresAt)-Date.now()));
    function invalidate(){epoch.current++;}
    return () => {invalidate();window.clearTimeout(initial);authorized.current=false;window.clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};
  },[check,clear,expiresAt]);
  function enroll(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field=event.currentTarget.elements.namedItem('reviewCode');
    if (field instanceof HTMLInputElement && field.value) {const code=field.value;field.value='';void check(code);}
  }
  function apply() {
    if (!document.hidden && Date.parse(expiresAt) > Date.now()) void check(undefined,true);
  }
  const queue = rows?.filter(r => !exceptions || isException(r)) ?? [];
  const task = queue.find(r => r.offerId === selected) ?? (!selected ? queue[0] : undefined);
  const verified = task?.slots.filter(slot => slot.status === 'verified').length ?? 0;
  const totals = (rows ?? []).flatMap(r => r.slots);
  return <section className={command?commandStyles.authorized:styles.card}>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {needCode ? <form onSubmit={enroll}><h2>{t('Permission to review sample documents', 'নমুনা নথি পর্যালোচনার অনুমতি')}</h2>
      <label>{t('Document reviewer one-time code', 'নথি পর্যালোচকের একবারের কোড')}<input type="password" name="reviewCode" required autoComplete="off" spellCheck={false}/></label>
      <button type="submit" className={styles.primary} disabled={busy}>{t('Enter document review', 'নথি পর্যালোচনায় প্রবেশ করুন')}</button></form> : !command&&
      <button type="button" className={styles.link} disabled={busy} onClick={() => void check()}>{t('View latest document status', 'নথির সর্বশেষ অবস্থা দেখুন')}</button>}
    {!rows && busy && <p className={styles.empty} role="status">{t('Loading approved job details…', 'অনুমোদিত কাজের তথ্য আনা হচ্ছে…')}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {command ? <Documents {...command} rows={rows} onChange={apply} allowReview={!!rows} refresh={!needCode&&<button type="button" aria-label={t('View latest document status', 'নথির সর্বশেষ অবস্থা দেখুন')} title={t('View latest document status', 'নথির সর্বশেষ অবস্থা দেখুন')} className={commandStyles.refresh} disabled={busy} onClick={()=>void check()}><RefreshCw size={17}/></button>}/> : rows && <>
      {role === 'manager' && <><h2>{t('Current document summary', 'নথির বর্তমান হিসাব')}</h2><dl className={styles.metrics}>{([
        [t('Jobs waiting for documents', 'নথি আসার অপেক্ষায় থাকা কাজ'),rows.filter(r=>r.slots.some(s=>s.status==='missing')).length],[t('Documents waiting for verification', 'যাচাইয়ের অপেক্ষায় নথি'),totals.filter(s=>s.status==='verification_pending').length],
        [t('Rejected documents', 'প্রত্যাখ্যাত নথি'),totals.filter(s=>s.status==='rejected').length],[t('Missing documents', 'অনুপস্থিত নথি'),totals.filter(s=>s.status==='missing').length],
        [t('Past the deadline', 'সময়সীমা পেরিয়েছে'),rows.filter(r=>r.overdue).length],[t('Document collection complete', 'নথি সংগ্রহ সম্পন্ন'),rows.filter(r=>r.state==='complete').length],
        [t('Jobs needing review', 'পর্যালোচনা প্রয়োজন এমন কাজ'),rows.filter(isException).length],
      ] as [string,number][]).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{num(value)}</dd></div>)}</dl></>}
      {queue.length ? <><label>{exceptions?t('Order to review', 'পর্যালোচনার অর্ডার'):t('Job order', 'কাজের অর্ডার')}<select value={task?.offerId??''} onChange={e=>{setSelected(e.target.value);setNotice('');}}>
        {!task && <option value="">{t('Choose your approved job', 'নিজের অনুমোদিত কাজ বাছুন')}</option>}
        {queue.map(r=><option key={r.offerId} value={r.offerId}>{r.orderId} · {t(...taskLabelPairs[r.state])}</option>)}</select></label>
        {task ? <div key={task.offerId}>
          <div className={styles.documentIntro}>
            <h2>{t(...taskLabelPairs[task.state])}</h2>
            <p>{t('Order', 'অর্ডার')} <bdi>{task.orderId}</bdi> {t('· Currently verified documents', '· বর্তমান যাচাইকৃত নথি')} {num(verified)} {t('/ 3', '/ ৩')}</p>
            <progress max={3} value={verified} aria-label={t('Verified document progress', 'যাচাইকৃত নথির অগ্রগতি')}/>
            {task.dueAt && <p>{t('Document collection deadline', 'নথি সংগ্রহের শেষ সময়')} <time dateTime={task.dueAt}>{readableDate(task.dueAt,lang)}</time> {t('(Dhaka time).', '(ঢাকা)।')}</p>}
            {task.overdue && <p className={styles.deadline}>{t('The document collection deadline has passed.', 'নথি সংগ্রহের সময়সীমা পেরিয়েছে।')}</p>}
            {task.payableRef && <p>{t('Sample payment reference', 'নমুনা প্রাপ্যের রেফারেন্স')} <bdi>{task.payableRef}</bdi></p>}
          </div>
          {camera && <Link className={styles.link} href={'/medical/partners/documents?offer='+encodeURIComponent(task.offerId)} prefetch={false}>{t('Back to the list of three documents', 'তিন নথির তালিকায় ফিরুন')}</Link>}
          {task.state!=='unavailable' && task.slots.filter(s=>!camera||s.kind==='guided_camera_photo').map(slot =>
            <DocumentSlotPanel key={slot.kind+slot.revision+slot.status} {...{task,slot,role,camera}} onChange={apply}/>)}
        </div> : <p className={styles.empty}>{t('The selected job was not found in this session. Choose an approved job from the list.', 'নির্বাচিত কাজটি এই সেশনে পাওয়া যায়নি। তালিকা থেকে অনুমোদিত কাজ বাছুন।')}</p>}</> :
        <p className={styles.empty}>{role === 'partner' ? t('There are no confirmed assignments for document collection right now. See the offers in your assignment list.', 'এখন নথি সংগ্রহের জন্য কোনো নিশ্চিত বরাদ্দ নেই। নিজের বরাদ্দের তালিকায় প্রস্তাব দেখুন।') : exceptions ? t('There are no document exceptions right now.', 'এই মুহূর্তে কোনো নথির ব্যতিক্রম নেই।') : t('There are no confirmed document collection jobs to review right now.', 'এখন পর্যালোচনার জন্য কোনো নিশ্চিত নথি সংগ্রহের কাজ নেই।')}</p>}
    </>}
  </section>;
}
