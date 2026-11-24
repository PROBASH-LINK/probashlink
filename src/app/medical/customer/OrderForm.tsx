import { useState, type FormEvent } from 'react';
import type { CustomerDraft } from '@/lib/medical/customer-order';
import { money, serviceNames, type Contact, type Location, type Offer } from './portal-api';
import { PackageInfo } from './Landing';
import styles from './customer.module.css';

const steps = ['ব্যক্তিগত তথ্য', 'সেবা নির্বাচন', 'দেখে নিশ্চিত করুন'];
const numerals = ['১', '২', '৩'];

function Choice({ title, value, options, change }: { title: string; value: string; options: readonly string[]; change: (value: string) => void }) {
  return <label className={styles.field}>{title}
    <select required value={value} onChange={event => change(event.target.value)}>
      <option value="">নির্বাচন করুন</option>
      {options.map(item => <option key={item} value={item}>{item}</option>)}
    </select>
  </label>;
}

export default function OrderForm({ draft, offer, contact, locations, change, submit, busy, saved }: {
  draft: CustomerDraft; offer: Offer; contact: Contact; locations: readonly Location[];
  change: (patch: Partial<CustomerDraft>) => void; submit: () => void; busy: boolean; saved: string;
}) {
  const step = draft.step;
  const [validation, setValidation] = useState('');
  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>('select:invalid, input:invalid');
    if (missing) {
      const text = missing instanceof HTMLSelectElement ? (missing.labels?.[0]?.firstChild?.textContent ?? 'এই তথ্য') + ' নির্বাচন করুন।' :
        missing.type === 'checkbox' ? 'এগোনোর আগে শর্ত পড়ে সম্মতি দিন।' : 'চালিয়ে যেতে একটি সেবা বেছে নিন।';
      setValidation(text); missing.focus(); return;
    }
    setValidation('');
    if (step === 1) change({ step: 2 });
    else if (step === 2 && draft.service === 'center_visit') change({ step: 3 });
    else if (step === 3 && draft.termsAccepted) submit();
  }
  return <section className={styles.section} aria-labelledby="order-heading">
    <p className={styles.kicker}>মেডিকেল আবেদন</p>
    <h1 id="order-heading" tabIndex={-1}>ধাপ {numerals[step - 1]} · {steps[step - 1]}</h1>
    <ol className={styles.progress} aria-label="আবেদনের অগ্রগতি">{steps.map((name, index) =>
      <li key={name} aria-current={index + 1 === step ? 'step' : undefined} data-done={index + 1 < step}><span>{numerals[index]}</span>{name}</li>)}</ol>
    <form onSubmit={next} className={styles.form} noValidate onChange={() => setValidation('')}>
      {validation && <p role="alert" className={styles.error}>{validation}</p>}
      <fieldset disabled={busy}>
        {step === 1 && <>
          <legend>নাম, মোবাইল ও এলাকা</legend>
          <p>এই প্রিভিউতে শুধু নমুনা তথ্য ব্যবহার করুন। চাইলে একবারেই সব ঘর পূরণ করতে পারেন।</p>
          <button type="button" className={styles.textButton} onClick={() => { setValidation(''); change({ ...contact, ...locations[0], termsAccepted: false }); }}>নমুনা তথ্য বসান</button>
          <div className={styles.fields}>
            <Choice title="আপনার নাম" value={draft.name} options={[contact.name]} change={name => change({ name, termsAccepted: false })}/>
            <Choice title="মোবাইল বা হোয়াটসঅ্যাপ নম্বর" value={draft.mobile} options={[contact.mobile]} change={mobile => change({ mobile, termsAccepted: false })}/>
            <Choice title="বিভাগ" value={draft.division} options={[...new Set(locations.map(p => p.division))]} change={division => change({ division, district: '', locality: '', termsAccepted: false })}/>
            <Choice title="জেলা" value={draft.district} options={locations.filter(p => p.division === draft.division).map(p => p.district)} change={district => change({ district, locality: '', termsAccepted: false })}/>
            <Choice title="উপজেলা বা এলাকা" value={draft.locality} options={locations.filter(p => p.division === draft.division && p.district === draft.district).map(p => p.locality)} change={locality => change({ locality, termsAccepted: false })}/>
          </div>
        </>}
        {step === 2 && <>
          <legend>কোথায় সেবা চান?</legend>
          <div className={styles.choices}>
            <label><input type="radio" name="service" required checked={draft.service === 'center_visit'}
              onChange={() => change({ service: 'center_visit', termsAccepted: false })}/>
              <span><strong>{serviceNames.center_visit}</strong>কেন্দ্রে গিয়ে মেডিকেলের জন্য অ্যাপয়েন্টমেন্টের আবেদন।</span></label>
            <label><input type="radio" name="service" required checked={draft.service === 'home_request'}
              onChange={() => change({ service: 'home_request', termsAccepted: false })}/>
              <span><strong>{serviceNames.home_request}</strong>আপনার এলাকায় পার্টনার ও খরচ নিশ্চিত হলে এই সেবা নেওয়া যাবে।</span></label>
          </div>
          {draft.service === 'home_request' && <p role="status" className={styles.notice}>এই এলাকায় বাসায় সেবার প্রাপ্যতা ও বাড়তি খরচ নিশ্চিত হয়নি। এখন টাকা দিতে হবে না। এগোতে সেন্টারে সেবা নির্বাচন করুন।</p>}
          <p><strong>প্যাকেজ {money(offer.packageMinor)}।</strong> মেডিকেল ও অ্যাপয়েন্টমেন্ট সহায়তা অন্তর্ভুক্ত। বাসায় সেবা, নমুনা সংগ্রহ ও পরিবহন অন্তর্ভুক্ত নয়।</p>
          <PackageInfo offer={offer}/>
          <p>কেন্দ্র সময় নিশ্চিত করার পর অ্যাপয়েন্টমেন্ট জানা যাবে। এখন নির্দিষ্ট দিনের নিশ্চয়তা নেই। পরিবর্তন বা বাতিলের জন্য অর্ডার থেকে সহায়তা নিন।</p>
        </>}
        {step === 3 && <>
          <legend>আপনার আবেদনের সারসংক্ষেপ</legend>
          <dl className={styles.facts}>
            <div><dt>নাম</dt><dd>{draft.name}</dd></div><div><dt>মোবাইল</dt><dd dir="ltr">{draft.mobile}</dd></div>
            <div><dt>এলাকা</dt><dd>{[draft.locality, draft.district, draft.division].join(', ')}</dd></div>
            <div><dt>সেবা</dt><dd>{draft.service && serviceNames[draft.service]}</dd></div><div><dt>মোট মূল্য</dt><dd>{money(offer.packageMinor)}</dd></div>
          </dl>
          <button type="button" className={styles.textButton} onClick={() => change({ step: 1, termsAccepted: false })}>তথ্য সংশোধন করুন</button>
          <fieldset className={styles.payment}><legend>কখন পেমেন্ট করবেন?</legend>
            <label><input type="radio" name="payment" checked={draft.paymentChoice === 'pay_later'} onChange={() => change({ paymentChoice: 'pay_later' })}/>পরে পেমেন্ট করুন</label>
            <label><input type="radio" name="payment" checked={draft.paymentChoice === 'pay_now'} onChange={() => change({ paymentChoice: 'pay_now' })}/>এখন পেমেন্ট করুন</label>
          </fieldset>
          <p>দুই ক্ষেত্রেই একই অর্ডার থাকবে। এই নমুনা পেমেন্টে বাস্তবে টাকা কাটা হয় না।</p>
          <label className={styles.agreement}><input type="checkbox" required checked={draft.termsAccepted}
            onChange={event => change({ termsAccepted: event.target.checked })}/><span>সেবা, প্যাকেজের মূল্য ও শর্ত দেখে সম্মত হয়েছি।</span></label>
        </>}
        <div className={styles.formActions}>
          {step > 1 && <button type="button" className={styles.secondary} onClick={() => change({ step: step === 3 ? 2 : 1 })}>আগের ধাপ</button>}
          <button type="submit" className={styles.primary} disabled={busy || (step === 2 && draft.service === 'home_request')}>
            {step === 3 ? 'অর্ডার নিশ্চিত করুন' : 'পরের ধাপ'} <span aria-hidden="true">→</span></button>
        </div>
      </fieldset>
    </form>
    <p className={styles.save} role="status">{saved}</p>
  </section>;
}
