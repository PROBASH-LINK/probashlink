import { useState } from 'react';
import Link from 'next/link';
import { assignmentStates, type ManagerAssignment } from '@/lib/medical/assignment-types';
import type { PartnerProfile } from '@/lib/medical/partner-registry';
import { summarizePartnerCoverage } from '@/lib/medical/partner-coverage';
import { partnerDistricts } from '@/lib/medical/partner-geography';
import { assignmentNames, districtName, gapName, metricNames, reasonName, serviceName, stageName } from './assignment-labels';
import { readableDate, type Update } from './Dashboard';
import { bnNumber } from './partner-api';
import styles from './partners.module.css';

const waiting = new Set(['awaiting_eligibility','searching','reassignment_pending']);
const offered = new Set(['partner_offered','awaiting_confirmation']);
const working = new Set(['confirmed','in_progress']);
const divisions = [...new Map(partnerDistricts.map(d => [d.division,d.divisionBn]))];
type NameMap = Map<string,string>;

export function CandidateEvidence({row,names}:{row:ManagerAssignment;names:NameMap}) {
  return <div>
    <p>{row.attemptedStages.length ? row.attemptedStages.map(stageName).join(' → ') : 'অনুসন্ধানের ধাপ এখনও নথিভুক্ত হয়নি।'}</p>
    {row.candidates.length ? <ol className={styles.candidateList}>{row.candidates.map(c => <li key={c.partnerId}>
      <strong>{names.get(c.partnerId) ?? c.partnerId}</strong>
      <span>{stageName(c.stage)}</span>
      <dl><div><dt>বরাদ্দের স্কোর</dt><dd>{bnNumber(c.score)}/১০০</dd></div><div><dt>খালি স্থান</dt><dd>{bnNumber(c.availableSlots)}</dd></div></dl>
      {c.missingMetrics.length > 0 && <details><summary>স্কোরের তথ্যসূত্র</summary><p>পরিমাপ নেই, নিরপেক্ষ মান ব্যবহৃত হয়েছে — {c.missingMetrics.map(k => metricNames[k] ?? 'অন্যান্য').join(', ')}।</p></details>}
    </li>)}</ol> : <p>এই অর্ডারের জন্য কোনো যোগ্য প্রার্থী তালিকাভুক্ত নেই।</p>}
    <p>বরাদ্দের নিয়ম <bdi>{row.ruleVersion}</bdi></p>
  </div>;
}

export function OrderRow({row,names,busy,update,expanded,hideCandidates}: {row:ManagerAssignment; names:NameMap; busy:boolean; update:Update; expanded?:boolean; hideCandidates?:boolean}) {
  const [candidate,setCandidate] = useState('');
  const [reason,setReason] = useState('');
  const eligible = row.candidates.some(c => c.partnerId === candidate);
  const protectedTask = row.gap === 'handoff_review' || row.reason === 'safe_handoff_required';
  const exception = row.state === 'manager_review_required';
  const canReassign = exception && !protectedTask && row.reason !== 'attempt_limit';
  return <details className={styles.details} open={expanded}><summary><bdi>{row.orderId}</bdi> · {assignmentNames[row.state]}</summary>
    <p>{districtName(row.district)} · {serviceName(row.service)}</p>
    <dl className={styles.facts}><div><dt>বর্তমান কারণ</dt><dd>{reasonName(row.reason)}</dd></div>
      {row.partnerId && <div><dt>পার্টনার</dt><dd>{names.get(row.partnerId) ?? <bdi>{row.partnerId}</bdi>}</dd></div>}
      {row.stage && <div><dt>নির্বাচনের ধাপ</dt><dd>{stageName(row.stage)}</dd></div>}
      {row.confirmBy && <div><dt>নিশ্চিতকরণের শেষ সময়</dt><dd>{readableDate(row.confirmBy)}</dd></div>}
      {row.taskDueAt && <div><dt>নথি সংগ্রহের শেষ সময়</dt><dd>{readableDate(row.taskDueAt)}</dd></div>}
      {row.gap && <div><dt>সেবার ঘাটতি</dt><dd>{gapName(row.gap)}</dd></div>}
    </dl>
    {!hideCandidates&&<><h3>অনুসন্ধান ও যোগ্য পার্টনার</h3><CandidateEvidence row={row} names={names}/></>}
    {exception && <section className={styles.group}><h3>ব্যতিক্রম সমাধান</h3>
      {protectedTask ? <p>চলমান কাজ ও নথির নিরাপদ হস্তান্তর ম্যানেজারের পর্যালোচনায় আছে।</p> :
        row.reason === 'attempt_limit' ? <p>চেষ্টার সীমা শেষ। বিকল্প সেবার ব্যবস্থা পর্যালোচনা করুন।</p> :
        <p>সেবার এলাকা, লাইসেন্স, সক্ষমতা ও কাজ নেওয়ার সময় পার্টনারের যাচাইকৃত রেকর্ডে মিলিয়ে নিন।</p>}
      <Link href="/medical/partners/manager" prefetch={false}>পার্টনার রেজিস্ট্রি দেখুন</Link>
      {canReassign && <fieldset className={styles.group} disabled={busy}><legend>নথিভুক্ত কারণসহ পদক্ষেপ</legend>
        <label>যাচাইয়ের ফল<select value={reason} onChange={e => setReason(e.target.value)}>
          <option value="">কারণ বাছুন</option>
          <option value="verified_conditions_changed">{reasonName('verified_conditions_changed')}</option>
          {row.candidates.length > 0 && <option value="reviewed_eligible_partner">{reasonName('reviewed_eligible_partner')}</option>}
        </select></label>
        {reason === 'reviewed_eligible_partner' && <label>যোগ্য পার্টনার বাছুন<select value={candidate} onChange={e => setCandidate(e.target.value)}>
          <option value="">পার্টনার বাছুন</option>{row.candidates.map(c => <option value={c.partnerId} key={c.partnerId}>{names.get(c.partnerId) ?? c.partnerId}</option>)}
        </select></label>}
        {reason === 'reviewed_eligible_partner' ? <button className={styles.secondary} disabled={!eligible}
          onClick={() => update({action:'manual',orderId:row.orderId,partnerId:candidate,reason}, 'পার্টনারকে প্রস্তাব দেওয়ার সিদ্ধান্ত নথিভুক্ত হয়েছে।')}>কারণসহ প্রস্তাব দিন</button> :
          <button className={styles.secondary} disabled={reason !== 'verified_conditions_changed'} onClick={() => update({action:'retry',orderId:row.orderId,reason}, 'পরিবর্তিত পরিস্থিতিতে আবার অনুসন্ধান করা হয়েছে।')}>আবার অনুসন্ধান করুন</button>}
      </fieldset>}
    </section>}
    <details className={styles.details}><summary>অর্ডারের বরাদ্দ ইতিহাস</summary>
    {row.history.length ? <ol className={styles.history}>{row.history.map((event,i) => <li key={i}><strong>{assignmentNames[event.state]}</strong>
      <span>{readableDate(event.at)} · {reasonName(event.reason)}</span>
      {event.partnerId && <span>পার্টনার · {names.get(event.partnerId) ?? event.partnerId}</span>}</li>)}</ol> : <p>এখনও কোনো পরিবর্তন নথিভুক্ত হয়নি।</p>}</details>
  </details>;
}

export default function AssignmentCenter({rows,profiles,checkedAt,exceptions,busy,update}: {
  rows:ManagerAssignment[]; profiles:PartnerProfile[]; checkedAt:number; exceptions:boolean; busy:boolean; update:Update;
}) {
  const [division,setDivision] = useState('');
  const [district,setDistrict] = useState('');
  const [service,setService] = useState('');
  const [partner,setPartner] = useState('');
  const [state,setState] = useState('');
  const names:NameMap = new Map(profiles.flatMap(p => p.partnerId ? [[p.partnerId,p.institutionName] as const] : []));
  const areas = partnerDistricts.filter(d => !division || d.division === division);
  const areaNames = new Set(areas.map(d => d.district));
  const filtered = rows.filter(r => (!division || areaNames.has(r.district)) && (!district || r.district === district) &&
    (!service || r.service === service) && (!partner || r.partnerId === partner || r.history.some(h => h.partnerId === partner)) &&
    (!state || r.state === state));
  const queue = exceptions ? filtered.filter(r => r.state === 'manager_review_required') : filtered;
  const expired = filtered.reduce((n,r) => n + r.history.filter(h => h.state === 'confirmation_expired').length,0);
  const received = filtered.reduce((n,r) => n + r.history.filter(h => h.state === 'partner_offered').length,0);
  const accepted = filtered.reduce((n,r) => n + r.history.filter(h => h.state === 'confirmed').length,0);
  const stats: [string,number][] = [
    ['বরাদ্দের অপেক্ষায়', filtered.filter(r => waiting.has(r.state)).length],
    ['চলমান প্রস্তাব', filtered.filter(r => offered.has(r.state)).length],
    ['নিশ্চিত ও চলমান কাজ', filtered.filter(r => working.has(r.state)).length],
    ['মেয়াদোত্তীর্ণ প্রস্তাব', expired],
    ['পুনরায় বরাদ্দের অপেক্ষায়', filtered.filter(r => r.state === 'reassignment_pending').length],
    ['নথি সংগ্রহের সময় পেরিয়েছে', filtered.filter(r => (working.has(r.state) || r.gap === 'handoff_review') && r.taskDueAt && Date.parse(r.taskDueAt) <= checkedAt).length],
    ['পার্টনারবিহীন খোলা অর্ডার', filtered.filter(r => !r.partnerId && !['cancelled','assignment_closed'].includes(r.state)).length],
    ['ম্যানেজারের পর্যালোচনায়', filtered.filter(r => r.state === 'manager_review_required').length],
  ];
  const coverage = summarizePartnerCoverage(profiles,checkedAt).filter(c => (!division || c.division === division) && (!district || c.district === district));
  return <>
    <button type="button" className={styles.primary} disabled={busy} onClick={() => update({action:'run'},'নমুনা অর্ডার, প্রস্তাব ও সময়সীমা পরীক্ষা করা হয়েছে।')}>বরাদ্দ ও সময়সীমা পরীক্ষা করুন</button>
    <fieldset className={styles.group}><legend>বরাদ্দের তালিকা বাছাই</legend>
      <div className={styles.grid}><label>বিভাগ<select value={division} onChange={e => {setDivision(e.target.value);setDistrict('');}}>
        <option value="">সব বিভাগ</option>{divisions.map(([id,bn]) => <option key={id} value={id}>{bn}</option>)}</select></label>
        <label>জেলা<select value={district} onChange={e => setDistrict(e.target.value)}><option value="">সব জেলা</option>{areas.map(a => <option key={a.district} value={a.district}>{a.districtBn}</option>)}</select></label>
        <label>সেবার ধরন<select value={service} onChange={e => setService(e.target.value)}><option value="">সব সেবা</option>{[...new Set(rows.map(r => r.service))].map(s => <option key={s} value={s}>{serviceName(s)}</option>)}</select></label>
        <label>পার্টনার<select value={partner} onChange={e => setPartner(e.target.value)}><option value="">সব পার্টনার</option>{[...names].map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>বরাদ্দের অবস্থা<select value={state} onChange={e => setState(e.target.value)}><option value="">সব অবস্থা</option>{assignmentStates.map(s => <option key={s} value={s}>{assignmentNames[s]}</option>)}</select></label>
      </div>
    </fieldset>
    {!exceptions && <><h3>নমুনা অর্ডারের হিসাব</h3><dl className={styles.metrics}>{stats.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{bnNumber(value)}</dd></div>)}</dl>
      <p>{received ? `মোট ${bnNumber(received)}টি প্রস্তাবের মধ্যে গ্রহণ করা হয়েছে ${bnNumber(accepted)}টি।` : 'গ্রহণের হার গণনার জন্য এখনও কোনো প্রস্তাব নেই।'}</p></>}
    <h3>{exceptions ? 'পর্যালোচনার অপেক্ষায়' : 'বরাদ্দের তালিকা'} ({bnNumber(queue.length)})</h3>
    {queue.length ? queue.map(r => <OrderRow key={r.orderId} row={r} {...{names,busy,update}}/>) : <p className={styles.empty}>{exceptions ? 'নির্বাচিত পরিসরে কোনো ব্যতিক্রম নেই।' : 'নির্বাচিত পরিসরে কোনো অর্ডার নেই।'}</p>}
    {!exceptions && <details className={styles.details}><summary>জেলাভিত্তিক পার্টনার সক্ষমতা ও ঘাটতি</summary>
      <p>রেজিস্ট্রিতে ঘোষিত সক্ষমতা একাধিক জেলার জন্য একই হতে পারে। প্রতিটি অর্ডারে স্থান সংরক্ষণের পর খালি স্থান যোগ্য প্রার্থীর পাশে দেখানো হয়।</p>
      <ul className={styles.coverage}>{coverage.map(c => <li key={c.district}><strong>{c.districtBn}</strong>
        <span>সেবা দিতে প্রস্তুত {bnNumber(c.availablePartners)} · ঘোষিত অবশিষ্ট স্থান {bnNumber(c.remainingCapacity)}</span>
        {c.coverage === 'uncovered' && <small>অনুমোদিত পার্টনার নেই</small>}
        {rows.some(r => r.district === c.district && r.gap) && <small>নথিভুক্ত ঘাটতি · {[...new Set(rows.filter(r => r.district === c.district && r.gap).map(r => gapName(r.gap!)))].join(', ')}</small>}
      </li>)}</ul>
    </details>}
  </>;
}
