'use client';
import Link from 'next/link';
import {useEffect, useState, type FormEvent} from 'react';
import {ArrowRight, Building2, Check, Eye, EyeOff, LockKeyhole, ShieldCheck} from 'lucide-react';
import {createClient,authClientConfiguration} from '@/utils/supabase/client';
import {ownerPilotEmail} from '@/lib/security/owner-pilot';
import {normalizePhone} from '@/lib/phone';
import {resumeVerifiedSession, verifiedDashboardPath, probashLinkLaunch} from '@/lib/security/session-persistence';
import {loginError,passwordSignInError} from '@/lib/security/google-login';
import s from './login.module.css';
import BrandLogo from '@/components/branding/BrandLogo';
import AymanLogo from '@/components/companies/AymanLogo';
import MahmudaLogo from '@/components/companies/MahmudaLogo';

function GoogleMark(){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11a9.4 9.4 0 0 1-4.08 6.17v5h6.61c3.87-3.57 6.08-8.83 6.08-14.67Z"/><path fill="#34A853" d="M24 44c5.52 0 10.15-1.83 13.53-4.87l-6.61-5c-1.83 1.23-4.17 1.97-6.92 1.97-5.3 0-9.79-3.58-11.4-8.41H5.77v5.16A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.6 27.69A12 12 0 0 1 12 24c0-1.28.22-2.53.6-3.69v-5.16H5.77A20 20 0 0 0 4 24c0 3.23.77 6.28 1.77 8.85l6.83-5.16Z"/><path fill="#EA4335" d="M24 11.9c3.01 0 5.7 1.04 7.83 3.09l5.87-5.87A19.7 19.7 0 0 0 24 4 20 20 0 0 0 5.77 15.15l6.83 5.16C14.21 15.48 18.7 11.9 24 11.9Z"/></svg>;}
// A fixed in-app return destination. The recipient route rechecks the signed-in account.
function loginDestination(verifiedHome:string) {
 let invitations=new URLSearchParams(window.location.search).get('intent')==='agency-invitations';
 try {
  invitations ||= sessionStorage.getItem('agency-invitation-return')==='1';
  sessionStorage.removeItem('agency-invitation-return');
 } catch { /* Device storage is optional. */ }
 return invitations && verifiedHome!=='/reset-password' ? '/agency-invitations' : verifiedHome;
}

export default function VerifiedLogin(){return <CompanyVerifiedLogin/>;}
export function CompanyVerifiedLogin({companyBrand}:{companyBrand?:'mahmuda'|'ayman'|'probashlink'}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState('');
 const [phone,setPhone]=useState(''),[otpSent,setOtpSent]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [showPassword,setShowPassword]=useState(false),[checkingSession,setCheckingSession]=useState(true);
 const [mode,setMode]=useState<'password'|'whatsapp'|'recovery'>('password');
 const [config,setConfig]=useState({whatsappLogin:false,googleLogin:false,preview:true});
 const [canSwitch,setCanSwitch]=useState(false);
 const [resumeError,setResumeError]=useState(false),[resumeRevision,setResumeRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  const callbackError=new URLSearchParams(window.location.search).get('error');

  void(async()=>{
   let clientReady=false;
   try{
    const current=await authClientConfiguration();
    if(controller.signal.aborted)return;
    // Keep this non-secret rejection code until successful navigation. Removing
    // the query through Next's history integration can remount/reset this form.
    if(callbackError)setError(loginError(callbackError));
    setConfig({whatsappLogin:current.whatsappLogin===true,googleLogin:current.googleLogin===true,preview:current.preview===true});
    await createClient();
    clientReady=true;
    const path=await resumeVerifiedSession(controller.signal, fetch, probashLinkLaunch(window.location.search));
    if(controller.signal.aborted)return;
    if(path){window.location.replace(loginDestination(path));return;}
   }catch{
    if(!controller.signal.aborted){
     setResumeError(true);setCanSwitch(clientReady);
     setError(clientReady?'We could not restore workspace access. Check your connection and try again.':loginError('AUTH_NOT_CONFIGURED'));
    }
   }
   if(!controller.signal.aborted)setCheckingSession(false);
  })();
  return()=>controller.abort();
 },[resumeRevision]);
 function changeMode(next:typeof mode){setMode(next);setError('');setNotice('');setOtpSent(false);setPassword('');setCode('');}
 async function googleSignIn(){
  if(busy||!config.googleLogin)return;
  setBusy(true);setError('');
  try{
   const client=await createClient();
   if(new URLSearchParams(window.location.search).get('intent')==='agency-invitations'){
    try {sessionStorage.setItem('agency-invitation-return','1');} catch { /* The workspace link is also available after sign-in. */ }
   }
   const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:`${window.location.origin}/auth/callback`,queryParams:{prompt:'select_account'}}});
   if(error)throw error;
  }catch{setError(loginError('GOOGLE_FAILED'));setBusy(false);}
 }
 async function switchAccount(){
  setBusy(true);
  try{await(await createClient()).auth.signOut({scope:'local'});setCanSwitch(false);setError('');setNotice('Sign in with your approved work account.');}
  catch{setError('Could not sign out. Please try again.');}finally{setBusy(false);}
 }
 async function signIn(event:FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setError('');setNotice('');
  try{
   const client=await createClient();
   if(mode==='recovery'){
    if(config.preview)throw Error('RECOVERY_PREVIEW');
    const {error}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:`${window.location.origin}/reset-password`});
    if(error)throw Error('RECOVERY_FAILED');
    setNotice('If this email is registered, you will receive a password reset link. Please check your inbox and spam folder.');return;
   }
   if(mode==='whatsapp'){
    if(!config.whatsappLogin)throw Error('WHATSAPP_UNAVAILABLE');
    const normalized=normalizePhone(phone);
    if(!/^[1-9][0-9]{7,14}$/.test(normalized)||phone.includes('@'))throw Error('INVALID_PHONE');
    if(!otpSent){
     const response=await fetch('/api/auth/staff-otp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:normalized})});
     if(!response.ok)throw Error('WHATSAPP_UNAVAILABLE');setCode('');setOtpSent(true);return;
    }
    const {error}=await client.auth.verifyOtp({phone:`+${normalized}`,token:code,type:'sms'});
    setCode('');if(error)throw Error('WHATSAPP_CODE_INVALID');
   }else{
    const identifier=email.trim();
    const result=await client.auth.signInWithPassword({email:identifier.toLowerCase()==='miraj'?ownerPilotEmail:identifier,password});
    setPassword('');if(result.error)throw Error(passwordSignInError(result.error));
   }
   // The app launch hint changes navigation only after current profile access is verified.
   if(probashLinkLaunch(window.location.search)){
    const destination=await resumeVerifiedSession(new AbortController().signal,fetch,true);
    if(!destination){setCanSwitch(true);throw Error('MAPPING_NOT_READY');}
    window.location.assign(loginDestination(destination));return;
   }
   const response=await fetch('/api/auth/session',{cache:'no-store',signal:AbortSignal.timeout(10000)}),session=await response.json();
   if(!response.ok){setCanSwitch(true);throw Error(session.error||'MAPPING_NOT_READY');}
   const destination=verifiedDashboardPath(session);if(!destination)throw Error('MAPPING_NOT_READY');
   window.location.assign(loginDestination(destination));
  }catch(failure){setError(loginError(failure instanceof Error?failure.message:''));}
  finally{setBusy(false);}
 }
 return <main className={s.page} data-workspace-palette={companyBrand === undefined || companyBrand === 'probashlink' ? '' : undefined} lang="en"><div className={s.shell}>
  <aside className={s.story}><div className={s.brandGroup}><Link href="/" className={s.brandHome} aria-label="PROBASH LINK home"><BrandLogo surface="login" decorative/></Link>
  {companyBrand==='ayman'?<div className={s.brand}><AymanLogo size={44}/>AYMAN TOURS &amp; TRAVELS</div>:companyBrand==='mahmuda'?<div className={s.brand}><MahmudaLogo size={44}/>Mahmuda Global</div>:null}</div><div className={s.storyBody}><div className={s.eyebrow}>ONE WORKSPACE. YOUR BUSINESS.</div><h2>A clear view.<br/>A connected team.</h2><p>Your people, conversations and daily operations, together in one place.</p><div className={s.previewCard}><div><span className={s.tile}><Building2 size={23}/></span><span><strong>Your agency workspace</strong><small>Everything you need to move forward</small></span><Check size={19}/></div><div className={s.cardLines}><span/><span/><span/></div><footer><span className={s.dot}/>Connected to your team</footer></div></div><div className={s.storyFooter}><ShieldCheck size={17}/> Agency access. Managed by your administrator.</div></aside>
  <section className={s.panel} aria-labelledby="login-title"><div className={s.formWrap}><span className={s.lock}><LockKeyhole size={23}/></span><p className={s.kicker}>WELCOME TO YOUR WORKSPACE</p><h1 id="login-title">{mode==='recovery'?'Reset your password':companyBrand==='ayman'||companyBrand==='mahmuda'?'Sign in to your workspace':'Sign in to PROBASHLINK'}</h1><p className={s.description}>{mode==='recovery'?'Enter your work email to receive a reset link.':companyBrand==='probashlink'?'Use your approved account. Your agency workspace opens automatically.':'Use your approved work account to continue.'}</p>
   {checkingSession?<p className={s.loading} role="status">Checking your session…</p>:<>
    {mode==='password'&&<><button type="button" className={s.google} disabled={busy||!config.googleLogin} aria-describedby={!config.googleLogin?'google-availability':undefined} onClick={googleSignIn}><GoogleMark/>Continue with Google</button>{!config.googleLogin&&<p id="google-availability" className={s.description}>Google sign-in is currently unavailable.</p>}<div className={s.divider}><span/>or sign in with email<span/></div></>}
    {config.whatsappLogin&&mode!=='recovery'&&<div className={s.methods} aria-label="Sign-in method">{(['password','whatsapp']as const).map(value=><button type="button" key={value} disabled={busy} aria-pressed={mode===value} onClick={()=>changeMode(value)}>{value==='password'?'Email':'WhatsApp code'}</button>)}</div>}
    <form onSubmit={signIn} className={s.form}>
     {mode==='whatsapp'?<><label htmlFor="login-phone">Registered WhatsApp number</label><input id="login-phone" type="tel" autoComplete="tel" placeholder="Include country code" value={phone} disabled={otpSent||busy} onChange={e=>setPhone(e.target.value)} maxLength={20} required/>{otpSent&&<><label htmlFor="login-code">Verification code</label><input id="login-code" value={code} disabled={busy} onChange={e=>setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/><button className={s.textButton} type="button" disabled={busy} onClick={()=>{setOtpSent(false);setCode('');setError('');}}>Use another number or request a new code</button></>}</>:<><label htmlFor="login-email">Email address</label><input id="login-email" type={mode==='recovery'?'email':'text'} inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="you@company.com" value={email} disabled={busy} onChange={e=>setEmail(e.target.value)} maxLength={254} required/>{mode==='password'&&<><div className={s.labelRow}><label htmlFor="login-password">Password</label><button type="button" className={s.textButton} disabled={busy} onClick={()=>changeMode('recovery')}>Forgot password?</button></div><div className={s.password}><input id="login-password" type={showPassword?'text':'password'} autoComplete="current-password" placeholder="Enter your password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} required/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} disabled={busy} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></>}</>}
     {error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p className={s.notice} role="status">{notice}</p>}
     {resumeError&&<button type="button" className={s.textButton} disabled={busy} onClick={()=>{setError('');setCheckingSession(true);setResumeError(false);setResumeRevision(value=>value+1);}}>Check connection again</button>}
     <button className={s.submit} disabled={busy}>{busy?'Please wait…':mode==='recovery'?'Send reset link':otpSent?'Verify code':mode==='whatsapp'?'Send verification code':'Sign in'}<ArrowRight size={18}/></button>
     {mode==='recovery'&&<button className={s.textButton} type="button" disabled={busy} onClick={()=>changeMode('password')}>Back to sign in</button>}
     {canSwitch&&<button type="button" className={s.textButton} disabled={busy} onClick={switchAccount}>Sign out of the current account</button>}
    </form>
   </>}
   <div className={s.invite}><ShieldCheck size={16}/><span>Access is available to invited team members only.</span></div>
  </div><footer className={s.footer}>{companyBrand==='ayman'?'AYMAN TOURS & TRAVELS':companyBrand==='mahmuda'?'Mahmuda Global':'PROBASHLINK'} <span>{companyBrand!=='probashlink'&&<><Link href={companyBrand==='ayman'?'/ayman':companyBrand==='mahmuda'?'/mahmuda':'/workspace'}>About</Link> · </>}<Link href="/privacy-policy">Privacy Policy</Link></span></footer></section>
 </div></main>;
}
