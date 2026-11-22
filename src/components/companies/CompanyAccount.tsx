'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {companyLabels,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {PASSWORD_MIN_LENGTH,PASSWORD_MAX_LENGTH,passwordSetupValidation} from '@/lib/security/password-setup';
import {signOut} from '@/lib/security/browser-session';
import {useStaffPageLanguage,useStaffRuntime} from '@/components/staff-dashboard/StaffRuntime';
import styles from './company-workspace.module.css';
import ac from './company-account.module.css';
import {Fingerprint,KeyRound,LogOut,RefreshCw,ShieldCheck,UserRound} from 'lucide-react';
type Account={company:IsolatedCompanyId;name:string;username:string;role:string;email:string;phone:string;can_edit_phone:boolean;identity_verified:boolean;setup_complete:boolean;last_sign_in_at:string|null;readOnly:boolean};
export default function CompanyAccount({company}:{company:IsolatedCompanyId}){
 return <CompanyAccountDetails key={company} company={company}/>;
}
function CompanyAccountDetails({company}:{company:IsolatedCompanyId}){
 const staff=useStaffRuntime()?.profile.role==='Staff';
 const language=useStaffPageLanguage('bn');
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [data,setData]=useState<Account|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
 const [phone,setPhone]=useState(''),[current,setCurrent]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
 useEffect(()=>{const abort=new AbortController();fetch(`/api/companies/${company}/account`,{cache:'no-store',signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('অ্যাকাউন্টের তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।');const value:Account=await r.json();if(value.company!==company)throw Error('এজেন্সির পরিচয় যাচাই করা যায়নি।');if(!abort.signal.aborted){setData(value);setPhone(value.phone);}}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});return()=>abort.abort();},[company,revision]);
 async function savePhone(e:FormEvent){e.preventDefault();if(busy||!data||data.readOnly||!data.can_edit_phone)return;setBusy(true);setError('');setMessage('');try{const r=await fetch(`/api/companies/${company}/account`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,previousPhone:data.phone}),signal:AbortSignal.timeout(20000)});const value=await r.json();if(r.status===409)throw Error('নম্বরটি অন্য সেশনে বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।');if(!r.ok||value.success!==true)throw Error('যোগাযোগের তথ্য সেভ নিশ্চিত হয়নি। রিফ্রেশ করে দেখুন।');setPhone(value.phone);setData(old=>old?{...old,phone:value.phone}:old);setMessage('নিজের যোগাযোগের নম্বর সংরক্ষিত হয়েছে।');}catch(e){setError(e instanceof Error?e.message:'সেভ হয়নি।');}finally{setBusy(false);}}
 async function savePassword(e:FormEvent){e.preventDefault();if(busy||data?.readOnly)return;const validation=passwordSetupValidation(password,confirm);if(validation||!current||current===password){setError(validation||'বর্তমান ও নতুন password আলাদা করে সঠিকভাবে দিন।');return;}setBusy(true);setError('');setMessage('');try{const r=await fetch(`/api/auth/password?company=${company}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({current_password:current,password}),signal:AbortSignal.timeout(25000)});const value=await r.json();if(!r.ok||value.success!==true)throw Error('Password পরিবর্তন নিশ্চিত হয়নি। বর্তমান password যাচাই করুন; Google দিয়ে লগইন করলে recovery পদ্ধতি ব্যবহার করুন।');setCurrent('');setPassword('');setConfirm('');setMessage('আপনার password পরিবর্তন হয়েছে।');}catch(e){setError(e instanceof Error?e.message:'Password পরিবর্তন হয়নি।');}finally{setBusy(false);}}
 const initials=(data?.name||'').trim().split(/\s+/).map(part=>part.charAt(0)).join('').slice(0,2).toUpperCase()||'?';
 return <section className={`${styles.moduleContent} ${ac.page}`}>
  {error&&<p role="alert" className={ac.banner} data-tone="error">{error}</p>}
  {message&&<p role="status" className={ac.banner} data-tone="ok">{message}</p>}
  {!data&&!error&&<p role="status" className={ac.note}>{t('অ্যাকাউন্ট লোড হচ্ছে…','Loading account…')}</p>}
  {data&&<>
   <header className={ac.hero}>
    <span className={ac.avatar} aria-hidden="true">{initials}</span>
    <div className={ac.heroText}>
     <small>{companyLabels[company]}</small>
     <h1>{data.name}</h1>
     <div className={ac.heroMeta}><b>@{data.username}</b>{data.email&&<span>· {data.email}</span>}</div>
     <div className={ac.chips}>
      <span className={ac.chip} data-tone="role"><UserRound size={14} aria-hidden="true"/>{data.role}</span>
      <span className={ac.chip} data-tone={data.identity_verified?'done':'todo'}><Fingerprint size={14} aria-hidden="true"/>{t('পরিচয় যাচাই','Identity')} · {data.identity_verified?t('সম্পূর্ণ','Verified'):t('বাকি','Pending')}</span>
      <span className={ac.chip} data-tone={data.setup_complete?'done':'todo'}><ShieldCheck size={14} aria-hidden="true"/>{t('অ্যাকাউন্ট setup','Account setup')} · {data.setup_complete?t('সম্পূর্ণ','Complete'):t('বাকি','Pending')}</span>
     </div>
    </div>
    <button type="button" className={ac.refresh} disabled={busy} onClick={()=>{setData(null);setError('');setRevision(n=>n+1);}}><RefreshCw size={16} aria-hidden="true"/>{t('রিফ্রেশ','Refresh')}</button>
   </header>
   <div className={ac.grid}>
    <section className={ac.card}>
     <h2><span><UserRound size={17} aria-hidden="true"/></span>{t('পরিচয় ও যোগাযোগ','Identity and contact')}</h2>
     <dl className={ac.rows}>
      <div className={ac.row}><dt>{t('নাম','Name')}</dt><dd>{data.name}</dd></div>
      <div className={ac.row}><dt>Username</dt><dd>{data.username}</dd></div>
      <div className={ac.row}><dt>{t('ভূমিকা','Role')}</dt><dd>{data.role}</dd></div>
      <div className={ac.row}><dt>{t('ইমেইল','Email')}</dt><dd>{data.email||'সংযুক্ত নেই'}</dd></div>
      <div className={ac.row}><dt>{t('পরিচয় যাচাই','Identity verification')}</dt><dd>{data.identity_verified?'সম্পূর্ণ':'বাকি'}</dd></div>
      <div className={ac.row}><dt>{t('অ্যাকাউন্ট setup','Account setup')}</dt><dd>{data.setup_complete?'সম্পূর্ণ':'বাকি'}</dd></div>
     </dl>
     <p className={ac.note}>নাম, username, role ও login email পরিবর্তনের জন্য Master-এর Staff Access ব্যবহার করতে হবে; এগুলোর সঙ্গে কাজের দায়িত্ব যুক্ত।</p>
     <form onSubmit={savePhone} className={ac.form}>
      <label className={ac.field}>{t('যোগাযোগের ফোন','Contact phone')}<input type="tel" maxLength={30} autoComplete="tel" disabled={!data.can_edit_phone||data.readOnly||busy} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <button className={ac.primary} disabled={!data.can_edit_phone||data.readOnly||busy||phone===data.phone}>{t('যোগাযোগ সংরক্ষণ','Save contact')}</button>
     </form>
     {!data.can_edit_phone&&<p className={ac.note}>সুরক্ষিত owner পরিচয়ের যোগাযোগ এখানে সম্পাদনা করা যায় না।</p>}
    </section>
    <section className={ac.card}>
     <h2><span><KeyRound size={17} aria-hidden="true"/></span>{t('Password পরিবর্তন','Change password')}</h2>
     <form onSubmit={savePassword} className={ac.form}>
      <label className={ac.field}>{t('বর্তমান password','Current password')}<input type="password" required autoComplete="current-password" maxLength={PASSWORD_MAX_LENGTH} value={current} onChange={e=>setCurrent(e.target.value)}/></label>
      <label className={ac.field}>{t('নতুন password','New password')}<input type="password" required autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label className={ac.field}>{t('নতুন password আবার দিন','Confirm new password')}<input type="password" required autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
      <button className={ac.primary} disabled={busy||data.readOnly}>{t('Password পরিবর্তন করুন','Update password')}</button>
     </form>
     <p className={ac.note}>Password মনে না থাকলে বা Google login ব্যবহার করলে sign-in পৃষ্ঠার recovery নির্দেশনা অনুসরণ করুন। <a href="/login">{t('Sign-in ও recovery','Sign-in and recovery')}</a></p>
    </section>
    <section className={`${ac.card} ${ac.session}`}>
     <div>
      <h2><span><ShieldCheck size={17} aria-hidden="true"/></span>{t('এই ডিভাইসের session','This device’s session')}</h2>
      <p>{t('এই এজেন্সির অনুমতি যাচাই করা হয়েছে। নিচের sign-out শুধু এই browser-এর session বন্ধ করবে। সব ডিভাইসের তালিকা বা একসঙ্গে প্রত্যাহারের সুবিধা এখানে চালু নেই।','Agency access has been verified. Signing out here ends this browser session. Other devices are managed separately.')}</p>
     </div>
     <button type="button" className={ac.danger} disabled={busy} onClick={async()=>{setBusy(true);try{await signOut();}catch{setBusy(false);setError('Sign-out নিশ্চিত হয়নি। আবার চেষ্টা করুন।');}}}><LogOut size={16} aria-hidden="true"/>{t('এই ডিভাইস থেকে sign out','Sign out of this device')}</button>
    </section>
    {data.readOnly&&<p role="status" className={ac.note}>Preview: কোনো অ্যাকাউন্ট পরিবর্তন চালু নেই।</p>}
   </div>
  </>}
 </section>;
}
