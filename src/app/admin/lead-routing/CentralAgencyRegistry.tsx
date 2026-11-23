'use client';

import Link from 'next/link';
import {useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import s from './routing.module.css';
import { useState, type FormEvent } from 'react';
const url = '/api/admin/marketplace-agencies';

export default function CentralAgencyRegistry({readOnly=false}:{readOnly?:boolean}) {
  const label = useAgencyLabel();
  const [message,setMessage] = useState('');
  const [saving,setSaving] = useState(false);
  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(readOnly)return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    try {
      const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:data.get('id'),name:data.get('name'),registration:data.get('registration'),
          kind:data.get('kind'),publish:data.get('publish')==='on'})});
      if (!response.ok) {
        setMessage(response.status===409?label(['এই আইডি ইতিমধ্যে ব্যবহৃত হয়েছে।','This agency ID is already in use.']):label(['এজেন্সি সংরক্ষণ করা যায়নি।','Could not save the agency.']));
        return;
      }
      const result=await response.json();
      if(result?.id!==String(data.get('id')||'').trim()){
        setMessage(label(['সেভ নিশ্চিত হয়নি। একই আইডি দিয়ে বর্তমান তালিকা যাচাই করুন।','Save unconfirmed. Check the registry using the same agency ID.']));
        return;
      }
      form.reset(); window.dispatchEvent(new Event('marketplace-agency-registered')); setMessage(label(['এজেন্সি সংরক্ষিত হয়েছে।','Agency added.']));
    } catch { setMessage(label(['সংযোগ পাওয়া যায়নি। একই আইডি ও তথ্য দিয়ে আবার চেষ্টা করুন।','Connection unavailable. Retry with the same agency ID and details.'])); }
    finally { setSaving(false); }
  }
  return <details className={s.registry}>
    <summary>{label(['এজেন্সি যোগ করুন','Add agency'])}</summary>
    <form onSubmit={register} className="grid gap-2">
      <label>{label(['এজেন্সি আইডি','Agency ID'])} <input name="id" required maxLength={60} pattern="[a-z][a-z0-9]*(-[a-z0-9]+)*" /></label>
      <label>{label(['প্রকাশ্য নাম','Public name'])} <input name="name" required maxLength={120} /></label>
      <label>{label(['নিবন্ধন নম্বর','Registration number'])} <input name="registration" maxLength={80} /></label>
      <label>{label(['প্রতিষ্ঠানের ধরন','Agency type'])} <select name="kind"><option value="recruiting">{label(['রিক্রুটিং','Recruiting'])}</option><option value="travel">{label(['ট্রাভেল','Travel'])}</option></select></label>
      <label><input type="checkbox" name="publish" /> {label(['পাবলিক ডিরেক্টরিতে পরিচয় প্রকাশ করুন','Publish in the public directory'])}</label>
      <button disabled={saving||readOnly} type="submit">{label(['এজেন্সি যোগ করুন','Add agency'])}</button>
    </form>
    {readOnly&&<p role="note">Preview/read-only: registration is disabled.</p>}
    <p role="status">{message}</p>
    <Link href="/admin/organization-factory">{label(['প্রতিষ্ঠান পর্যালোচনা ও সেটআপ','Review organizations and setup'])}</Link>
  </details>;
}
