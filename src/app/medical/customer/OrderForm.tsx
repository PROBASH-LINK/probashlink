import { useState, type FormEvent } from 'react';
import type { CustomerDraft } from '@/lib/medical/customer-order';
import { money, pick, serviceNames, tierDetails, tierNames, type Contact, type Location, type Offer } from './portal-api';
import { PriceBreakdown } from './Landing';
import { useMedicalPreferences, useMedicalText } from '@/components/medical-ui/MedicalPreferences';
import styles from './customer.module.css';

const steps = [['Personal details', 'ব্যক্তিগত তথ্য'], ['Choose a service', 'সেবা নির্বাচন'], ['Review and confirm', 'দেখে নিশ্চিত করুন']] as const;
const numerals = [['1', '১'], ['2', '২'], ['3', '৩']] as const;

function Choice({ title, value, options, change }: { title: string; value: string; options: readonly string[]; change: (value: string) => void }) {
  const t = useMedicalText();
  return <label className={styles.field}>{title}
    <select required value={value} onChange={event => change(event.target.value)}>
      <option value="">{t('Select', 'নির্বাচন করুন')}</option>
      {options.map(item => <option key={item} value={item}>{item}</option>)}
    </select>
  </label>;
}

export default function OrderForm({ draft, offer, contact, locations, change, submit, busy, saved }: {
  draft: CustomerDraft; offer: Offer; contact: Contact; locations: readonly Location[];
  change: (patch: Partial<CustomerDraft>) => void; submit: () => void; busy: boolean; saved: string;
}) {
  const { t, lang } = useMedicalPreferences();
  const step = draft.step;
  const [validation, setValidation] = useState('');
  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>('select:invalid, input:invalid');
    if (missing) {
      const text = missing instanceof HTMLSelectElement ? (missing.labels?.[0]?.firstChild?.textContent ?? t('This field', 'এই তথ্য')) + t(': please make a selection.', ' নির্বাচন করুন।') :
        missing.type === 'checkbox' ? t('Please read the terms and agree before continuing.', 'এগোনোর আগে শর্ত পড়ে সম্মতি দিন।') : t('To continue, please choose a service.', 'চালিয়ে যেতে একটি সেবা বেছে নিন।');
      setValidation(text); missing.focus(); return;
    }
    setValidation('');
    if (step === 1) change({ step: 2 });
    else if (step === 2 && draft.service === 'center_visit') change({ step: 3 });
    else if (step === 3 && draft.termsAccepted) submit();
  }
  return <section className={styles.section} aria-labelledby="order-heading">
    <p className={styles.kicker}>{t('Medical application', 'মেডিকেল আবেদন')}</p>
    <h1 id="order-heading" tabIndex={-1}>{t('Step', 'ধাপ')} {pick(t, numerals[step - 1])} · {pick(t, steps[step - 1])}</h1>
    <ol className={styles.progress} aria-label={t('Application progress', 'আবেদনের অগ্রগতি')}>{steps.map((name, index) =>
      <li key={name[0]} aria-current={index + 1 === step ? 'step' : undefined} data-done={index + 1 < step}><span>{pick(t, numerals[index])}</span>{pick(t, name)}</li>)}</ol>
    <form onSubmit={next} className={styles.form} noValidate onChange={() => setValidation('')}>
      {validation && <p role="alert" className={styles.error}>{validation}</p>}
      <fieldset disabled={busy}>
        {step === 1 && <>
          <legend>{t('Name, mobile and area', 'নাম, মোবাইল ও এলাকা')}</legend>
          <p>{t('In this preview, use sample details only. You can fill in every field at once if you like.', 'এই প্রিভিউতে শুধু নমুনা তথ্য ব্যবহার করুন। চাইলে একবারেই সব ঘর পূরণ করতে পারেন।')}</p>
          <button type="button" className={styles.textButton} onClick={() => { setValidation(''); change({ ...contact, ...locations[0], termsAccepted: false }); }}>{t('Fill in sample details', 'নমুনা তথ্য বসান')}</button>
          <div className={styles.fields}>
            <Choice title={t('Your name', 'আপনার নাম')} value={draft.name} options={[contact.name]} change={name => change({ name, termsAccepted: false })}/>
            <Choice title={t('Mobile or WhatsApp number', 'মোবাইল বা হোয়াটসঅ্যাপ নম্বর')} value={draft.mobile} options={[contact.mobile]} change={mobile => change({ mobile, termsAccepted: false })}/>
            <Choice title={t('Division', 'বিভাগ')} value={draft.division} options={[...new Set(locations.map(p => p.division))]} change={division => change({ division, district: '', locality: '', termsAccepted: false })}/>
            <Choice title={t('District', 'জেলা')} value={draft.district} options={locations.filter(p => p.division === draft.division).map(p => p.district)} change={district => change({ district, locality: '', termsAccepted: false })}/>
            <Choice title={t('Upazila or area', 'উপজেলা বা এলাকা')} value={draft.locality} options={locations.filter(p => p.division === draft.division && p.district === draft.district).map(p => p.locality)} change={locality => change({ locality, termsAccepted: false })}/>
          </div>
        </>}
        {step === 2 && <>
          <legend>{t('Where do you want the service?', 'কোথায় সেবা চান?')}</legend>
          <div className={styles.choices}>
            <label><input type="radio" name="service" required checked={draft.service === 'center_visit'}
              onChange={() => change({ service: 'center_visit', termsAccepted: false })}/>
              <span><strong>{t(...serviceNames.center_visit)}</strong>{t('Apply for a medical appointment by visiting the center.', 'কেন্দ্রে গিয়ে মেডিকেলের জন্য অ্যাপয়েন্টমেন্টের আবেদন।')}</span></label>
            <label><input type="radio" name="service" required checked={draft.service === 'home_request'}
              onChange={() => change({ service: 'home_request', termsAccepted: false })}/>
              <span><strong>{t(...serviceNames.home_request)}</strong>{t('This service is available once a partner and the cost are confirmed in your area.', 'আপনার এলাকায় পার্টনার ও খরচ নিশ্চিত হলে এই সেবা নেওয়া যাবে।')}</span></label>
          </div>
          {draft.service === 'home_request' && <p role="status" className={styles.notice}>{t('Home service availability and any extra cost are not confirmed for this area. You do not need to pay now. To continue, choose service at the center.', 'এই এলাকায় বাসায় সেবার প্রাপ্যতা ও বাড়তি খরচ নিশ্চিত হয়নি। এখন টাকা দিতে হবে না। এগোতে সেন্টারে সেবা নির্বাচন করুন।')}</p>}
          <fieldset className={styles.payment}><legend>{t('Which service level?', 'কোন স্তরের সেবা?')}</legend>
            {(['normal', 'premium'] as const).map(tier => <label key={tier}><input type="radio" name="tier" checked={draft.tier === tier}
              onChange={() => change({ tier, termsAccepted: false })}/>
              <span><strong>{t(...tierNames[tier])} · {money(offer.tiers[tier].serviceFeeMinor, lang)}</strong>{t(...tierDetails[tier])}</span></label>)}
          </fieldset>
          <PriceBreakdown offer={offer} tier={draft.tier}/>
          <p>{t('You will learn the appointment time after the center confirms it. A specific day is not guaranteed yet. To change or cancel, get help from your order.', 'কেন্দ্র সময় নিশ্চিত করার পর অ্যাপয়েন্টমেন্ট জানা যাবে। এখন নির্দিষ্ট দিনের নিশ্চয়তা নেই। পরিবর্তন বা বাতিলের জন্য অর্ডার থেকে সহায়তা নিন।')}</p>
        </>}
        {step === 3 && <>
          <legend>{t('Summary of your application', 'আপনার আবেদনের সারসংক্ষেপ')}</legend>
          <dl className={styles.facts}>
            <div><dt>{t('Name', 'নাম')}</dt><dd>{draft.name}</dd></div><div><dt>{t('Mobile', 'মোবাইল')}</dt><dd dir="ltr">{draft.mobile}</dd></div>
            <div><dt>{t('Area', 'এলাকা')}</dt><dd>{[draft.locality, draft.district, draft.division].join(', ')}</dd></div>
            <div><dt>{t('Service', 'সেবা')}</dt><dd>{draft.service && t(...serviceNames[draft.service])}</dd></div>
            <div><dt>{t('Service level', 'সেবার স্তর')}</dt><dd>{t(...tierNames[draft.tier])}</dd></div>
            <div><dt>{t('Total price', 'মোট মূল্য')}</dt><dd>{money(offer.tiers[draft.tier].totalMinor, lang)}</dd></div>
          </dl>
          <PriceBreakdown offer={offer} tier={draft.tier}/>
          <button type="button" className={styles.textButton} onClick={() => change({ step: 1, termsAccepted: false })}>{t('Edit details', 'তথ্য সংশোধন করুন')}</button>
          <fieldset className={styles.payment}><legend>{t('When will you pay the service fee?', 'সার্ভিস ফি কখন দেবেন?')}</legend>
            <label><input type="radio" name="payment" checked={draft.paymentChoice === 'pay_later'} onChange={() => change({ paymentChoice: 'pay_later' })}/>{t('Only the slip fee now (', 'এখন শুধু স্লিপ ফি (')}{money(offer.estimatedAppointmentMinor, lang)}{t('); service fee later', '); সার্ভিস ফি পরে')}</label>
            <label><input type="radio" name="payment" checked={draft.paymentChoice === 'pay_now'} onChange={() => change({ paymentChoice: 'pay_now' })}/>{t('Slip fee and service fee now (', 'স্লিপ ফি ও সার্ভিস ফি এখনই (')}{money(offer.estimatedAppointmentMinor + offer.tiers[draft.tier].serviceFeeMinor, lang)}{t(')', ')')}</label>
          </fieldset>
          <p>{t('Only the Wafid slip fee is paid upfront. The centre\'s medical fee is paid at the centre, and the service fee can be paid later. If the result is unfit, the service fee is refunded in full; the slip and centre fees cannot be refunded. No real money is taken in this sample payment.', 'আগে শুধু Wafid স্লিপ ফি দিতে হয়। মেডিকেল সেন্টারের ফি কেন্দ্রে দেবেন, আর সার্ভিস ফি চাইলে পরে। ফলাফল Unfit হলে সার্ভিস ফি পুরোটা ফেরত; স্লিপ ও কেন্দ্রের ফি ফেরতযোগ্য নয়। এই নমুনা পেমেন্টে বাস্তবে টাকা কাটা হয় না।')}</p>
          <label className={styles.agreement}><input type="checkbox" required checked={draft.termsAccepted}
            onChange={event => change({ termsAccepted: event.target.checked })}/><span>{t('I have reviewed the service, package price and terms, and I agree.', 'সেবা, প্যাকেজের মূল্য ও শর্ত দেখে সম্মত হয়েছি।')}</span></label>
        </>}
        <div className={styles.formActions}>
          {step > 1 && <button type="button" className={styles.secondary} onClick={() => change({ step: step === 3 ? 2 : 1 })}>{t('Previous step', 'আগের ধাপ')}</button>}
          <button type="submit" className={styles.primary} disabled={busy || (step === 2 && draft.service === 'home_request')}>
            {step === 3 ? t('Confirm order', 'অর্ডার নিশ্চিত করুন') : t('Next step', 'পরের ধাপ')} <span aria-hidden="true">→</span></button>
        </div>
      </fieldset>
    </form>
    <p className={styles.save} role="status">{saved}</p>
  </section>;
}
