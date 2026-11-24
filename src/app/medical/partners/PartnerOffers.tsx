import { useState } from 'react';
import type { PartnerAssignment } from '@/lib/medical/assignment-types';
import { requiredDocumentKinds } from '@/lib/medical/task';
import { documentLabels } from '../document-labels';
import { readableDate, type Update } from './Dashboard';
import { assignmentNames, districtName, reasonName, serviceName } from './assignment-labels';
import styles from './partners.module.css';

function Offer({offer, checkedAt, busy, update}: {offer: PartnerAssignment; checkedAt:number; busy: boolean; update: Update}) {
  const [decline, setDecline] = useState('');
  const waiting = ['partner_offered', 'awaiting_confirmation'].includes(offer.state);
  const onTask = ['confirmed', 'in_progress'].includes(offer.state);
  const inTime = Date.parse(offer.confirmBy) > checkedAt;
  const remaining = requiredDocumentKinds.filter(kind => !offer.documents.includes(kind));
  return <article className={styles.task}>
    <h3>অর্ডার <bdi>{offer.orderId}</bdi></h3>
    <p>{districtName(offer.district)} · {serviceName(offer.service)} · <strong>{assignmentNames[offer.state]}</strong></p>
    {waiting && <><p>প্রস্তাব গ্রহণের শেষ সময় <time dateTime={offer.confirmBy}>{readableDate(offer.confirmBy)}</time> (ঢাকা)।</p>
      {inTime ? <fieldset disabled={busy}>
        <button type="button" className={styles.primary} onClick={() => update({action:'respond', offerId:offer.offerId, decision:'confirm', reason:'partner_confirmed'}, 'অর্ডার নিশ্চিত হয়েছে। নথি সংগ্রহ শুরু করতে পারবেন।')}>অর্ডার নিশ্চিত করুন</button>
        <details className={styles.details}><summary>প্রস্তাবটি নিতে পারছি না</summary>
          <label>ফিরিয়ে দেওয়ার কারণ<select value={decline} onChange={e => setDecline(e.target.value)}>
            <option value="">কারণ বাছুন</option>
            {['unavailable','cannot_deliver','capacity_changed'].map(code => <option key={code} value={code}>{reasonName(code)}</option>)}
          </select></label>
          <button type="button" className={styles.secondary} disabled={!decline} onClick={() => update({action:'respond',offerId:offer.offerId,decision:'decline',reason:decline}, 'প্রস্তাব ফিরিয়ে দেওয়ার কারণ নথিভুক্ত হয়েছে।')}>কারণসহ ফিরিয়ে দিন</button>
        </details></fieldset> : <p>প্রস্তাবের সময় শেষ হয়েছে। সর্বশেষ বরাদ্দ দেখুন।</p>}</>}
    {onTask && offer.contact && <dl className={styles.facts}><div><dt>এই কাজের নমুনা গ্রাহক</dt><dd>{offer.contact.name}</dd></div>
      <div><dt>যোগাযোগের নমুনা নম্বর</dt><dd><bdi>{offer.contact.mobile}</bdi></dd></div></dl>}
    {onTask && remaining.length > 0 && <fieldset className={styles.group} disabled={busy}><legend>নমুনা নথি জমা দিন</legend>
      <p>একটি নমুনা বাছলে স্থানীয় যাচাই নথিভুক্ত হবে।</p>
      <div className={styles.actions}>{remaining.map(kind => <button className={styles.secondary} type="button" key={kind}
        onClick={() => update({action:'collect', offerId:offer.offerId, kind}, 'নমুনা নথির যাচাই নথিভুক্ত হয়েছে।')}>{documentLabels[kind].bn}</button>)}</div>
    </fieldset>}
    <details className={styles.details}><summary>বরাদ্দের অবস্থা দেখুন</summary>
      <dl className={styles.facts}><div><dt>প্রস্তাবের সময়</dt><dd>{readableDate(offer.offeredAt)}</dd></div>
        {offer.confirmedAt && <div><dt>দায়িত্ব গ্রহণ</dt><dd>{readableDate(offer.confirmedAt)}</dd></div>}
        {offer.taskDueAt && <div><dt>নথি সংগ্রহের শেষ সময়</dt><dd>{readableDate(offer.taskDueAt)}</dd></div>}
        {requiredDocumentKinds.map(kind => <div key={kind}><dt>{documentLabels[kind].bn}</dt><dd>{offer.documents.includes(kind) ? 'যাচাইকৃত নমুনা' : 'অপেক্ষমাণ'}</dd></div>)}
        {offer.payableRef && <div><dt>নমুনা প্রাপ্যের রেফারেন্স</dt><dd><bdi>{offer.payableRef}</bdi></dd></div>}
      </dl></details>
  </article>;
}
export default function PartnerOffers({rows, checkedAt, busy, update}: {rows: PartnerAssignment[]; checkedAt:number; busy: boolean; update: Update}) {
  return rows.length ? rows.map(offer => <Offer key={offer.offerId} {...{offer,checkedAt,busy,update}}/>) : <p>আপনার প্রতিষ্ঠানের জন্য এখন কোনো বরাদ্দ দেখা যাচ্ছে না।</p>;
}
