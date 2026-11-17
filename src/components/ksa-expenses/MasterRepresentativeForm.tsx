'use client';

import {useRef, useState, type FormEvent} from 'react';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import css from './master-work-ledger.module.css';

export type RepresentativeInput = {name: string; workRate: number; kafalaRate: number; whatsapp?:string|null; whatsappConsent?:boolean};

function parseRate(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isSafeInteger(Math.round(number * 100)) ? number : null;
}

type Props = {
  initial?: RepresentativeInput;
  existing?: boolean;
  onSave: (input: RepresentativeInput) => Promise<void>;
  onCancel: () => void;
};

export default function MasterRepresentativeForm({initial, existing = false, onSave, onCancel}: Props) {
  const {language} = useMasterLanguage();
  const t = (en: string, bn: string) => language === 'en' ? en : bn;
  const [name, setName] = useState(initial?.name ?? '');
  const [work, setWork] = useState(initial ? String(initial.workRate) : '');
  const [kafala, setKafala] = useState(initial ? String(initial.kafalaRate) : '');
  const [whatsapp,setWhatsapp] = useState(initial?.whatsapp ?? '');
  const [consent,setConsent] = useState(initial?.whatsappConsent === true && Boolean(initial?.whatsapp));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const normalized = name.trim().replace(/\s+/g, ' ');
    const workRate = parseRate(work);
    const kafalaRate = parseRate(kafala);
    if (!normalized || workRate === null || kafalaRate === null) {
      setError(t('Enter the name and both rates. Enter 0 when that stage has no charge.', 'নাম ও দুই রেট দিন। কোনো ধাপে বিল না হলে ০ দিন।'));
      return;
    }
    const number=whatsapp.trim();
    if (number && !/^\+[1-9]\d{7,14}$/.test(number)) {
      setError(t('Enter the number with + and its country code.', 'দেশের কোডসহ + দিয়ে নম্বর লিখুন।'));
      return;
    }
    setError('');
    sending.current = true;
    setBusy(true);
    try {
      const allowed=Boolean(number)&&consent;
      const contactChanged=!existing || number!==(initial?.whatsapp??'') || allowed!==(initial?.whatsappConsent===true);
      await onSave({name: normalized, workRate, kafalaRate, ...(contactChanged?{whatsapp:number||null,whatsappConsent:allowed}:{})});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Could not save. Please retry.', 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <form className={css.form} onSubmit={submit}>
    <h3>{existing ? t('Edit rates', 'রেট সম্পাদনা') : t('New Saudi representative', 'নতুন সৌদি প্রতিনিধি')}</h3>
    <fieldset className={css.fields} disabled={busy}>
      <label>{t('Representative name', 'প্রতিনিধির নাম')}<input value={name} required maxLength={100} readOnly={existing} onChange={e => setName(e.target.value)}/></label>
      <label>{t('Work rate (BDT)', 'কাজের রেট (টাকা)')}<input type="number" min="0" step="0.01" inputMode="decimal" required value={work} onChange={e => setWork(e.target.value)}/></label>
      <label>{t('Kafala rate (BDT)', 'কাফালার রেট (টাকা)')}<input type="number" min="0" step="0.01" inputMode="decimal" required value={kafala} onChange={e => setKafala(e.target.value)}/></label>
      <label>{t('WhatsApp with country code (optional)','দেশের কোডসহ WhatsApp (ঐচ্ছিক)')}<input type="tel" autoComplete="off" maxLength={16} placeholder="+966…" value={whatsapp} onChange={e=>{setWhatsapp(e.target.value);setConsent(false);}}/></label>
    </fieldset>
    <label className={css.consent}><input type="checkbox" checked={consent} disabled={busy||!whatsapp.trim()} onChange={e=>setConsent(e.target.checked)}/>
      <span>{t('I verified this is the representative’s WhatsApp number and they agreed to AL ISLAH ticket and arrival notices.','আমি প্রতিনিধির WhatsApp নম্বর যাচাই করেছি এবং তিনি AL ISLAH-এর টিকিট ও আগমনের বার্তা পেতে সম্মতি দিয়েছেন।')}</span>
    </label>
    {existing && <small>{t('New rates apply to future assignments. Current passengers keep their assigned rates.', 'নতুন অ্যাসাইনমেন্টে নতুন রেট প্রযোজ্য হবে। আগে অ্যাসাইন করা যাত্রীর হিসাব আগের রেটেই চলবে।')}</small>}
    {error && <p className={css.error} role="alert">{error}</p>}
    <div className={css.actions}><button className={css.primary} type="submit" disabled={busy}>{existing ? t('Save rates', 'রেট সংরক্ষণ') : t('Add representative', 'প্রতিনিধি যোগ করুন')}</button><button type="button" className={css.button} disabled={busy} onClick={onCancel}>{t('Cancel', 'বাতিল')}</button></div>
  </form>;
}
