'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { ownerAuthFetch, ownerPilotEmail, ownerPilotOrigin } from '@/lib/security/owner-pilot';

export default function OwnerAuthPilot({ publishableKey }: { publishableKey: string }) {
  const [client] = useState(() => createClient(ownerPilotOrigin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'alislah-owner-pilot' },
    global: { fetch: ownerAuthFetch() },
  }));
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [factor, setFactor] = useState('');
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (!factor) {
        const login = await client.auth.signInWithPassword({ email: ownerPilotEmail, password });
        setPassword('');
        if (login.error) throw new Error('লগইন হয়নি। নতুন Auth পাসওয়ার্ড ও ইমেইল নিশ্চিতকরণ পরীক্ষা করুন।');
        if (login.data.user.email?.toLowerCase() !== ownerPilotEmail || !login.data.user.email_confirmed_at) {
          await client.auth.signOut({ scope: 'local' });
          throw new Error('মালিকের নিশ্চিত করা ইমেইল প্রয়োজন।');
        }
        const factors = await client.auth.mfa.listFactors();
        if (factors.error) throw new Error('MFA তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।');
        const existing = factors.data.totp.find(item => item.status === 'verified');
        if (existing) { setFactor(existing.id); return; }
        const enrollment = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: `AL ISLAH owner ${Date.now()}` });
        if (enrollment.error) throw new Error('MFA সেটআপ শুরু হয়নি। Auth সেটিংস পরীক্ষা করতে হবে।');
        setFactor(enrollment.data.id); setQr(enrollment.data.totp.qr_code);
        return;
      }
      const challenge = await client.auth.mfa.challengeAndVerify({ factorId: factor, code });
      setCode('');
      if (challenge.error) throw new Error('কোড মেলেনি। Authenticator-এর বর্তমান কোড দিন।');
      const user = await client.auth.getUser();
      const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (user.error || user.data.user.email?.toLowerCase() !== ownerPilotEmail || !user.data.user.email_confirmed_at ||
          assurance.error || assurance.data.currentLevel !== 'aal2') throw new Error('সম্পূর্ণ যাচাই হয়নি।');
      setQr(''); setVerified(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'যাচাই করা যায়নি।');
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true); setError('');
    try {
      const result = await client.auth.signOut({ scope: 'local' });
      if (result.error) throw new Error('সেশন শেষ হয়নি। আবার চেষ্টা করুন।');
      setVerified(false); setFactor(''); setQr(''); setPassword(''); setCode('');
    } catch { setError('সেশন শেষ হয়নি। আবার চেষ্টা করুন।'); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen min-h-dvh bg-surface-slate-100 px-4 py-8 sm:p-6 flex items-center justify-center">
    <section className="auth-panel w-full min-w-0 max-w-md rounded-3xl bg-surface-white p-6 sm:p-8 shadow-sm border border-line-slate-200">
      <p className="text-sm font-semibold text-ink-emerald-700">AL ISLAH INTERNATIONAL</p>
      <h1 className="mt-3 text-2xl font-bold text-ink-slate-900">Miraj-এর অ্যাকাউন্ট যাচাই</h1>
      <p className="mt-3 text-sm text-ink-slate-600">এই পৃষ্ঠায় আপনার আসল Supabase Auth লগইন ও MFA যাচাই হবে। ব্যবসার রেকর্ড পড়া বা পরিবর্তন করা হবে না।</p>
      <p className="mt-3 text-base font-semibold text-ink-slate-900 break-all">{ownerPilotEmail}</p>
      {verified ? <div role="status" className="mt-6 rounded-xl bg-surface-emerald-50 p-4 text-ink-emerald-900">
        <p className="font-semibold">লগইন ও MFA যাচাই সফল হয়েছে।</p>
        <p className="mt-2 text-sm">MFA সেটআপ প্রস্তুত। Dashboard-এর সেশন শুরু করতে সাধারণ লগইন পৃষ্ঠায় একই Auth পাসওয়ার্ড ও বর্তমান MFA কোড ব্যবহার করুন।</p>
        <Link href="/login" className="mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Dashboard-এ লগইন করুন</Link>
      </div> : <form onSubmit={submit} className="mt-6 space-y-4">
        {factor ? <>
          {qr && <div className="text-sm text-ink-slate-600"><p>নিজের Authenticator অ্যাপে QR স্ক্যান করুন। QR বা কোড চ্যাটে পাঠাবেন না।</p>
            {/* Supabase-generated image only; never inject SVG markup. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="MFA সেটআপ QR কোড" width={220} height={220} className="mx-auto my-3" />
          </div>}
          <label className="block text-sm">Authenticator code<input value={code} onChange={event => setCode(event.target.value)} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required className="mt-1 block w-full rounded-xl border p-3" /></label>
        </> : <label className="block text-sm">নতুন Auth অ্যাকাউন্টের পাসওয়ার্ড<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required className="mt-1 block w-full rounded-xl border p-3" /></label>}
        <button disabled={busy} className="min-h-12 w-full rounded-xl bg-emerald-700 p-3 text-white font-semibold disabled:bg-emerald-800 disabled:cursor-wait">{busy ? 'যাচাই হচ্ছে…' : factor ? 'MFA যাচাই করুন' : 'লগইন করে MFA সেটআপ করুন'}</button>
      </form>}
      {error && <p role="alert" className="mt-4 text-sm text-ink-red-700">{error}</p>}
      {factor && <button disabled={busy} onClick={signOut} className="mt-5 min-h-11 text-sm font-medium text-ink-emerald-800 underline underline-offset-4">এই পরীক্ষার সেশন শেষ করুন</button>}
      <p className="mt-6 text-sm text-ink-slate-600">সেশন শুধু এই খোলা পৃষ্ঠার মেমরিতে থাকে। পৃষ্ঠা বন্ধ বা রিফ্রেশ করলে আবার লগইন করতে হবে।</p>
    </section>
  </main>;
}
