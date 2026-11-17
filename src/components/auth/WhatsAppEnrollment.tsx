'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
export default function WhatsAppEnrollment() {
  const [info,setInfo]=useState<{phone:string;ready:boolean;confirmed:boolean}|null>(null);
  const [sent,setSent]=useState(false),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [cooldown,setCooldown]=useState(0);
  useEffect(()=>{if(!cooldown)return;const timer=setTimeout(()=>setCooldown(value=>value-1),1000);return()=>clearTimeout(timer);},[cooldown]);
  useEffect(()=>{const controller=new AbortController();void fetch('/api/auth/whatsapp-enrollment',{signal:controller.signal,cache:'no-store'}).then(async r=>{if(r.ok)setInfo(await r.json());}).catch(()=>{});return()=>controller.abort();},[]);
  if(!info)return null;
  async function submit(){setBusy(true);setMessage('');try{
    if(!info)return;
    if(sent){const client=await createClient();const result=await client.auth.verifyOtp({phone:info.phone,token:code,type:'sms'});setCode('');if(result.error)throw Error();setInfo({...info,confirmed:true});setMessage('WhatsApp নম্বর যাচাই হয়েছে। পরের বার WhatsApp OTP দিয়ে লগইন করতে পারবেন।');}
    else {const response=await fetch('/api/auth/staff-otp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:info.phone})});if(!response.ok)throw Error();setSent(true);setCooldown(60);setMessage('নিবন্ধিত WhatsApp নম্বরে পাওয়া কোড দিন।');}
  }catch{setMessage('কোড পাঠানো বা যাচাই হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');}finally{setBusy(false);}}
  return <section className="rounded-2xl border bg-surface-white p-5 space-y-3"><h2 className="font-bold">WhatsApp OTP লগইন</h2><p className="text-sm">নিবন্ধিত নম্বর: {info.phone}</p>{info.confirmed?<p>নম্বর যাচাই করা আছে।</p>:!info.ready?<p>WhatsApp OTP-এর সার্ভার সেটআপ এখনও সম্পূর্ণ হয়নি।</p>:<><p className="text-sm">এই নিবন্ধিত নম্বর দিয়ে সরাসরি login page থেকে WhatsApp কোড চাইতে পারবেন। চাইলে এখান থেকেও পরীক্ষা করতে পারেন।</p>{sent&&<label className="block">WhatsApp code<input className="block rounded-lg border p-2" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>}<button type="button" disabled={busy||(sent&&code.length!==6)} onClick={submit} className="rounded-xl bg-emerald-700 text-white px-4 py-3 disabled:opacity-50">{busy?'অপেক্ষা করুন…':sent?'কোড যাচাই করুন':'WhatsApp লগইন কোড পাঠান'}</button>{sent&&<button type="button" disabled={busy||cooldown>0} className="ml-3 text-sm underline disabled:opacity-50" onClick={()=>{setSent(false);setCode('');setMessage('আবার কোড পাঠানোর বোতাম চাপুন।');}}>{cooldown>0?`${cooldown} সেকেন্ড পরে আবার পাঠাতে পারবেন`:'কোড আবার পাঠান'}</button>}</>}{message&&<p role="status" className="text-sm">{message}</p>}</section>;
}
