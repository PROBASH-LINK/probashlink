import { useState } from 'react';
import Link from 'next/link';
import { assignmentStates, type ManagerAssignment } from '@/lib/medical/assignment-types';
import type { PartnerProfile } from '@/lib/medical/partner-registry';
import { summarizePartnerCoverage } from '@/lib/medical/partner-coverage';
import { partnerDistricts } from '@/lib/medical/partner-geography';
import { assignmentLabel, districtLabel, divisionLabel, formatDateTime, formatNumber, gapLabel, metricLabel, reasonLabel, serviceLabel, stageLabel } from './assignment-labels';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import type { Update } from './Dashboard';
import styles from './partners.module.css';

const waiting = new Set(['awaiting_eligibility','searching','reassignment_pending']);
const offered = new Set(['partner_offered','awaiting_confirmation']);
const working = new Set(['confirmed','in_progress']);
const divisions = [...new Map(partnerDistricts.map(d => [d.division,d.divisionBn]))];
type NameMap = Map<string,string>;

export function CandidateEvidence({row,names}:{row:ManagerAssignment;names:NameMap}) {
  const {lang,t}=useMedicalPreferences();
  return <div>
    <p>{row.attemptedStages.length ? row.attemptedStages.map(n => stageLabel(n,lang)).join(' → ') : t('The search stages have not been recorded yet.', 'অনুসন্ধানের ধাপ এখনও নথিভুক্ত হয়নি।')}</p>
    {row.candidates.length ? <ol className={styles.candidateList}>{row.candidates.map(c => <li key={c.partnerId}>
      <strong>{names.get(c.partnerId) ?? c.partnerId}</strong>
      <span>{stageLabel(c.stage,lang)}</span>
      <dl><div><dt>{t('Assignment score', 'বরাদ্দের স্কোর')}</dt><dd>{formatNumber(c.score,lang)}{t('/100', '/১০০')}</dd></div><div><dt>{t('Free slots', 'খালি স্থান')}</dt><dd>{formatNumber(c.availableSlots,lang)}</dd></div></dl>
      {c.missingMetrics.length > 0 && <details><summary>{t('Score data sources', 'স্কোরের তথ্যসূত্র')}</summary><p>{t('No measurement available; a neutral value was used —', 'পরিমাপ নেই, নিরপেক্ষ মান ব্যবহৃত হয়েছে —')} {c.missingMetrics.map(k => metricLabel(k,lang)).join(', ')}{t('.', '।')}</p></details>}
    </li>)}</ol> : <p>{t('No eligible candidate is listed for this order.', 'এই অর্ডারের জন্য কোনো যোগ্য প্রার্থী তালিকাভুক্ত নেই।')}</p>}
    <p>{t('Assignment rule', 'বরাদ্দের নিয়ম')} <bdi>{row.ruleVersion}</bdi></p>
  </div>;
}

export function OrderRow({row,names,busy,update,expanded,hideCandidates}: {row:ManagerAssignment; names:NameMap; busy:boolean; update:Update; expanded?:boolean; hideCandidates?:boolean}) {
  const {lang,t}=useMedicalPreferences();
  const [candidate,setCandidate] = useState('');
  const [reason,setReason] = useState('');
  const eligible = row.candidates.some(c => c.partnerId === candidate);
  const protectedTask = row.gap === 'handoff_review' || row.reason === 'safe_handoff_required';
  const exception = row.state === 'manager_review_required';
  const canReassign = exception && !protectedTask && row.reason !== 'attempt_limit';
  return <details className={styles.details} open={expanded}><summary><bdi>{row.orderId}</bdi> · {assignmentLabel(row.state,lang)}</summary>
    <p>{districtLabel(row.district,lang)} · {serviceLabel(row.service,lang)}</p>
    <dl className={styles.facts}><div><dt>{t('Current reason', 'বর্তমান কারণ')}</dt><dd>{reasonLabel(row.reason,lang)}</dd></div>
      {row.partnerId && <div><dt>{t('Partner', 'পার্টনার')}</dt><dd>{names.get(row.partnerId) ?? <bdi>{row.partnerId}</bdi>}</dd></div>}
      {row.stage && <div><dt>{t('Selection stage', 'নির্বাচনের ধাপ')}</dt><dd>{stageLabel(row.stage,lang)}</dd></div>}
      {row.confirmBy && <div><dt>{t('Confirmation deadline', 'নিশ্চিতকরণের শেষ সময়')}</dt><dd>{formatDateTime(row.confirmBy,lang)}</dd></div>}
      {row.taskDueAt && <div><dt>{t('Document collection deadline', 'নথি সংগ্রহের শেষ সময়')}</dt><dd>{formatDateTime(row.taskDueAt,lang)}</dd></div>}
      {row.gap && <div><dt>{t('Service gap', 'সেবার ঘাটতি')}</dt><dd>{gapLabel(row.gap,lang)}</dd></div>}
    </dl>
    {!hideCandidates&&<><h3>{t('Search and eligible partners', 'অনুসন্ধান ও যোগ্য পার্টনার')}</h3><CandidateEvidence row={row} names={names}/></>}
    {exception && <section className={styles.group}><h3>{t('Exception resolution', 'ব্যতিক্রম সমাধান')}</h3>
      {protectedTask ? <p>{t('Ongoing work and documents are under manager review for a safe handoff.', 'চলমান কাজ ও নথির নিরাপদ হস্তান্তর ম্যানেজারের পর্যালোচনায় আছে।')}</p> :
        row.reason === 'attempt_limit' ? <p>{t('The attempt limit has been reached. Review alternative service arrangements.', 'চেষ্টার সীমা শেষ। বিকল্প সেবার ব্যবস্থা পর্যালোচনা করুন।')}</p> :
        <p>{t('Check the partner\'s verified record for service area, license, capacity and availability to take work.', 'সেবার এলাকা, লাইসেন্স, সক্ষমতা ও কাজ নেওয়ার সময় পার্টনারের যাচাইকৃত রেকর্ডে মিলিয়ে নিন।')}</p>}
      <Link href="/medical/partners/manager" prefetch={false}>{t('View partner registry', 'পার্টনার রেজিস্ট্রি দেখুন')}</Link>
      {canReassign && <fieldset className={styles.group} disabled={busy}><legend>{t('Action with a recorded reason', 'নথিভুক্ত কারণসহ পদক্ষেপ')}</legend>
        <label>{t('Verification result', 'যাচাইয়ের ফল')}<select value={reason} onChange={e => setReason(e.target.value)}>
          <option value="">{t('Select a reason', 'কারণ বাছুন')}</option>
          <option value="verified_conditions_changed">{reasonLabel('verified_conditions_changed',lang)}</option>
          {row.candidates.length > 0 && <option value="reviewed_eligible_partner">{reasonLabel('reviewed_eligible_partner',lang)}</option>}
        </select></label>
        {reason === 'reviewed_eligible_partner' && <label>{t('Select an eligible partner', 'যোগ্য পার্টনার বাছুন')}<select value={candidate} onChange={e => setCandidate(e.target.value)}>
          <option value="">{t('Select a partner', 'পার্টনার বাছুন')}</option>{row.candidates.map(c => <option value={c.partnerId} key={c.partnerId}>{names.get(c.partnerId) ?? c.partnerId}</option>)}
        </select></label>}
        {reason === 'reviewed_eligible_partner' ? <button className={styles.secondary} disabled={!eligible}
          onClick={() => update({action:'manual',orderId:row.orderId,partnerId:candidate,reason}, t('The decision to offer the work to the partner has been recorded.', 'পার্টনারকে প্রস্তাব দেওয়ার সিদ্ধান্ত নথিভুক্ত হয়েছে।'))}>{t('Offer with reason', 'কারণসহ প্রস্তাব দিন')}</button> :
          <button className={styles.secondary} disabled={reason !== 'verified_conditions_changed'} onClick={() => update({action:'retry',orderId:row.orderId,reason}, t('The search was run again under the changed conditions.', 'পরিবর্তিত পরিস্থিতিতে আবার অনুসন্ধান করা হয়েছে।'))}>{t('Search again', 'আবার অনুসন্ধান করুন')}</button>}
      </fieldset>}
    </section>}
    <details className={styles.details}><summary>{t('Order assignment history', 'অর্ডারের বরাদ্দ ইতিহাস')}</summary>
    {row.history.length ? <ol className={styles.history}>{row.history.map((event,i) => <li key={i}><strong>{assignmentLabel(event.state,lang)}</strong>
      <span>{formatDateTime(event.at,lang)} · {reasonLabel(event.reason,lang)}</span>
      {event.partnerId && <span>{t('Partner ·', 'পার্টনার ·')} {names.get(event.partnerId) ?? event.partnerId}</span>}</li>)}</ol> : <p>{t('No changes have been recorded yet.', 'এখনও কোনো পরিবর্তন নথিভুক্ত হয়নি।')}</p>}</details>
  </details>;
}

export default function AssignmentCenter({rows,profiles,checkedAt,exceptions,busy,update}: {
  rows:ManagerAssignment[]; profiles:PartnerProfile[]; checkedAt:number; exceptions:boolean; busy:boolean; update:Update;
}) {
  const {lang,t}=useMedicalPreferences();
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
    [t('Awaiting assignment', 'বরাদ্দের অপেক্ষায়'), filtered.filter(r => waiting.has(r.state)).length],
    [t('Offers in progress', 'চলমান প্রস্তাব'), filtered.filter(r => offered.has(r.state)).length],
    [t('Confirmed and in-progress work', 'নিশ্চিত ও চলমান কাজ'), filtered.filter(r => working.has(r.state)).length],
    [t('Expired offers', 'মেয়াদোত্তীর্ণ প্রস্তাব'), expired],
    [t('Awaiting reassignment', 'পুনরায় বরাদ্দের অপেক্ষায়'), filtered.filter(r => r.state === 'reassignment_pending').length],
    [t('Document collection overdue', 'নথি সংগ্রহের সময় পেরিয়েছে'), filtered.filter(r => (working.has(r.state) || r.gap === 'handoff_review') && r.taskDueAt && Date.parse(r.taskDueAt) <= checkedAt).length],
    [t('Open orders without a partner', 'পার্টনারবিহীন খোলা অর্ডার'), filtered.filter(r => !r.partnerId && !['cancelled','assignment_closed'].includes(r.state)).length],
    [t('Under manager review', 'ম্যানেজারের পর্যালোচনায়'), filtered.filter(r => r.state === 'manager_review_required').length],
  ];
  const coverage = summarizePartnerCoverage(profiles,checkedAt).filter(c => (!division || c.division === division) && (!district || c.district === district));
  return <>
    <button type="button" className={styles.primary} disabled={busy} onClick={() => update({action:'run'},t('Sample orders, offers and deadlines have been checked.', 'নমুনা অর্ডার, প্রস্তাব ও সময়সীমা পরীক্ষা করা হয়েছে।'))}>{t('Check assignments and deadlines', 'বরাদ্দ ও সময়সীমা পরীক্ষা করুন')}</button>
    <fieldset className={styles.group}><legend>{t('Filter the assignment list', 'বরাদ্দের তালিকা বাছাই')}</legend>
      <div className={styles.grid}><label>{t('Division', 'বিভাগ')}<select value={division} onChange={e => {setDivision(e.target.value);setDistrict('');}}>
        <option value="">{t('All divisions', 'সব বিভাগ')}</option>{divisions.map(([id,bn]) => <option key={id} value={id}>{divisionLabel(id,bn,lang)}</option>)}</select></label>
        <label>{t('District', 'জেলা')}<select value={district} onChange={e => setDistrict(e.target.value)}><option value="">{t('All districts', 'সব জেলা')}</option>{areas.map(a => <option key={a.district} value={a.district}>{districtLabel(a.district,lang)}</option>)}</select></label>
        <label>{t('Service type', 'সেবার ধরন')}<select value={service} onChange={e => setService(e.target.value)}><option value="">{t('All services', 'সব সেবা')}</option>{[...new Set(rows.map(r => r.service))].map(s => <option key={s} value={s}>{serviceLabel(s,lang)}</option>)}</select></label>
        <label>{t('Partner', 'পার্টনার')}<select value={partner} onChange={e => setPartner(e.target.value)}><option value="">{t('All partners', 'সব পার্টনার')}</option>{[...names].map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>{t('Assignment status', 'বরাদ্দের অবস্থা')}<select value={state} onChange={e => setState(e.target.value)}><option value="">{t('All statuses', 'সব অবস্থা')}</option>{assignmentStates.map(s => <option key={s} value={s}>{assignmentLabel(s,lang)}</option>)}</select></label>
      </div>
    </fieldset>
    {!exceptions && <><h3>{t('Sample order summary', 'নমুনা অর্ডারের হিসাব')}</h3><dl className={styles.metrics}>{stats.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{formatNumber(value,lang)}</dd></div>)}</dl>
      <p>{received ? lang==='bn' ? `মোট ${formatNumber(received,lang)}টি প্রস্তাবের মধ্যে গ্রহণ করা হয়েছে ${formatNumber(accepted,lang)}টি।` : `${formatNumber(accepted,lang)} of ${formatNumber(received,lang)} offers have been accepted.` : t('There are no offers yet to calculate an acceptance rate.', 'গ্রহণের হার গণনার জন্য এখনও কোনো প্রস্তাব নেই।')}</p></>}
    <h3>{exceptions ? t('Awaiting review', 'পর্যালোচনার অপেক্ষায়') : t('Assignment list', 'বরাদ্দের তালিকা')} ({formatNumber(queue.length,lang)})</h3>
    {queue.length ? queue.map(r => <OrderRow key={r.orderId} row={r} {...{names,busy,update}}/>) : <p className={styles.empty}>{exceptions ? t('No exceptions in the selected range.', 'নির্বাচিত পরিসরে কোনো ব্যতিক্রম নেই।') : t('No orders in the selected range.', 'নির্বাচিত পরিসরে কোনো অর্ডার নেই।')}</p>}
    {!exceptions && <details className={styles.details}><summary>{t('Partner capacity and gaps by district', 'জেলাভিত্তিক পার্টনার সক্ষমতা ও ঘাটতি')}</summary>
      <p>{t('Declared capacity in the registry may be the same for more than one district. After a slot is reserved for each order, the remaining slots are shown beside the eligible candidate.', 'রেজিস্ট্রিতে ঘোষিত সক্ষমতা একাধিক জেলার জন্য একই হতে পারে। প্রতিটি অর্ডারে স্থান সংরক্ষণের পর খালি স্থান যোগ্য প্রার্থীর পাশে দেখানো হয়।')}</p>
      <ul className={styles.coverage}>{coverage.map(c => <li key={c.district}><strong>{districtLabel(c.district,lang)}</strong>
        <span>{t('Ready to serve', 'সেবা দিতে প্রস্তুত')} {formatNumber(c.availablePartners,lang)} {t('· Declared remaining slots', '· ঘোষিত অবশিষ্ট স্থান')} {formatNumber(c.remainingCapacity,lang)}</span>
        {c.coverage === 'uncovered' && <small>{t('No approved partner', 'অনুমোদিত পার্টনার নেই')}</small>}
        {rows.some(r => r.district === c.district && r.gap) && <small>{t('Recorded gap ·', 'নথিভুক্ত ঘাটতি ·')} {[...new Set(rows.filter(r => r.district === c.district && r.gap).map(r => gapLabel(r.gap!,lang)))].join(', ')}</small>}
      </li>)}</ul>
    </details>}
  </>;
}
