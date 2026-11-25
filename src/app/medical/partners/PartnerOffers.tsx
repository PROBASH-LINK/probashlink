import { useState } from 'react';
import Link from 'next/link';
import type { AssignmentState, PartnerAssignment } from '@/lib/medical/assignment-types';
import { requiredDocumentKinds } from '@/lib/medical/task';
import { documentLabels } from '../document-labels';
import { readableDate, type Update } from './Dashboard';
import { assignmentNames, districtName, reasonName, serviceName } from './assignment-labels';
import { capabilityNamesEn } from './partner-api';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import { Status } from './PartnerStatus';
import styles from './partners.module.css';

const assignmentNamesEn: Record<AssignmentState, string> = {
  awaiting_eligibility: 'Waiting for eligibility check', searching: 'Looking for a suitable partner', partner_offered: 'Job offered',
  awaiting_confirmation: 'Waiting for partner confirmation', confirmed: 'Confirmed by partner', in_progress: 'Document collection in progress',
  declined: 'Offer declined by partner', confirmation_expired: 'Offer expired', reassignment_pending: 'Waiting to be reassigned',
  manager_review_required: 'Manager review needed', cancelled: 'Order cancelled', assignment_closed: 'Document collection complete',
};
const declineReasonsEn: Record<string, string> = {
  unavailable: 'Not available at the set time', cannot_deliver: 'Cannot provide the service as required', capacity_changed: 'Capacity for new jobs has changed',
};
function Offer({offer, checkedAt, busy, update}: {offer: PartnerAssignment; checkedAt:number; busy: boolean; update: Update}) {
  const [decline, setDecline] = useState('');
  const { lang, t } = useMedicalPreferences();
  const waiting = ['partner_offered', 'awaiting_confirmation'].includes(offer.state);
  const onTask = ['confirmed', 'in_progress'].includes(offer.state);
  const inTime = Date.parse(offer.confirmBy) > checkedAt;
  return <article className={styles.task}>
    <div className={styles.sectionHeading}><h3>{t('Order', 'অর্ডার')} <bdi>{offer.orderId}</bdi></h3>
      <Status tone={waiting?'warning':onTask?'info':'neutral'}>{lang === 'en' ? assignmentNamesEn[offer.state] : assignmentNames[offer.state]}</Status></div>
    <p>{lang === 'en' ? offer.district : districtName(offer.district)} · {lang === 'en' ? (offer.service === 'home_request' ? 'Home service request' : capabilityNamesEn[offer.service as keyof typeof capabilityNamesEn] ?? 'Other services') : serviceName(offer.service)}</p>
    {waiting && <><p className={styles.deadline}>{t('Offer must be accepted by', 'প্রস্তাব গ্রহণের শেষ সময়')} <time dateTime={offer.confirmBy}>{readableDate(offer.confirmBy, lang)}</time> {t('(Dhaka time).', '(ঢাকা)।')}</p>
      {inTime ? <fieldset disabled={busy}>
        <button type="button" className={styles.primary} onClick={() => update({action:'respond', offerId:offer.offerId, decision:'confirm', reason:'partner_confirmed'}, t('Order confirmed. You can now start collecting documents.', 'অর্ডার নিশ্চিত হয়েছে। নথি সংগ্রহ শুরু করতে পারবেন।'))}>{t('Confirm order', 'অর্ডার নিশ্চিত করুন')}</button>
        <details className={styles.details}><summary>{t('I cannot take this offer', 'প্রস্তাবটি নিতে পারছি না')}</summary>
          <label>{t('Reason for declining', 'ফিরিয়ে দেওয়ার কারণ')}<select value={decline} onChange={e => setDecline(e.target.value)}>
            <option value="">{t('Choose a reason', 'কারণ বাছুন')}</option>
            {['unavailable','cannot_deliver','capacity_changed'].map(code => <option key={code} value={code}>{lang === 'en' ? declineReasonsEn[code] : reasonName(code)}</option>)}
          </select></label>
          <button type="button" className={styles.secondary} disabled={!decline} onClick={() => update({action:'respond',offerId:offer.offerId,decision:'decline',reason:decline}, t('Reason for declining recorded.', 'প্রস্তাব ফিরিয়ে দেওয়ার কারণ নথিভুক্ত হয়েছে।'))}>{t('Decline with reason', 'কারণসহ ফিরিয়ে দিন')}</button>
        </details></fieldset> : <p>{t('The offer time has ended. Please see the latest assignment.', 'প্রস্তাবের সময় শেষ হয়েছে। সর্বশেষ বরাদ্দ দেখুন।')}</p>}</>}
    {onTask && offer.contact && <dl className={styles.facts}><div><dt>{t('Sample customer for this job', 'এই কাজের নমুনা গ্রাহক')}</dt><dd>{offer.contact.name}</dd></div>
      <div><dt>{t('Sample contact number', 'যোগাযোগের নমুনা নম্বর')}</dt><dd><bdi>{offer.contact.mobile}</bdi></dd></div></dl>}
    {onTask && offer.contact && <Link className={styles.primary} href={'/medical/partners/documents?offer='+encodeURIComponent(offer.offerId)} prefetch={false}>{t('Submit documents', 'নথি জমা দিন')}</Link>}
    <details className={styles.details}><summary>{t('View assignment status', 'বরাদ্দের অবস্থা দেখুন')}</summary>
      <dl className={styles.facts}><div><dt>{t('Offer time', 'প্রস্তাবের সময়')}</dt><dd>{readableDate(offer.offeredAt, lang)}</dd></div>
        {offer.confirmedAt && <div><dt>{t('Accepted on', 'দায়িত্ব গ্রহণ')}</dt><dd>{readableDate(offer.confirmedAt, lang)}</dd></div>}
        {offer.taskDueAt && <div><dt>{t('Document collection deadline', 'নথি সংগ্রহের শেষ সময়')}</dt><dd>{readableDate(offer.taskDueAt, lang)}</dd></div>}
        {requiredDocumentKinds.map(kind => <div key={kind}><dt>{t(documentLabels[kind].en, documentLabels[kind].bn)}</dt><dd>{offer.documents.includes(kind) ? t('Verified sample', 'যাচাইকৃত নমুনা') : t('Pending', 'অপেক্ষমাণ')}</dd></div>)}
        {offer.payableRef && <div><dt>{t('Sample payment reference', 'নমুনা প্রাপ্যের রেফারেন্স')}</dt><dd><bdi>{offer.payableRef}</bdi></dd></div>}
      </dl></details>
  </article>;
}
export default function PartnerOffers({rows, checkedAt, busy, update}: {rows: PartnerAssignment[]; checkedAt:number; busy: boolean; update: Update}) {
  const { t } = useMedicalPreferences();
  return rows.length ? rows.map(offer => <Offer key={offer.offerId} {...{offer,checkedAt,busy,update}}/>) : <p className={styles.empty}>{t('No assignments are showing for your institution right now.', 'আপনার প্রতিষ্ঠানের জন্য এখন কোনো বরাদ্দ দেখা যাচ্ছে না।')}</p>;
}
