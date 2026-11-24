'use client';
import {useState,type FormEvent} from 'react';
import {ArrowRight,Check,CheckCircle2,Eye,EyeOff,KeyRound,LoaderCircle,ShieldCheck,Link2Off} from 'lucide-react';
import s from './password-setup.module.css';
import BrandLogo from '@/components/branding/BrandLogo';
import {PASSWORD_MIN_LENGTH,PASSWORD_MAX_LENGTH} from '@/lib/security/password-setup';
export type SetupState='checking'|'ready'|'invalid'|'success'|'unavailable'|'uncertain';
type Props={state:SetupState;password:string;confirm:string;busy:boolean;error:string;notice?:string;preview?:boolean;onPassword:(value:string)=>void;onConfirm:(value:string)=>void;onSubmit:(event:FormEvent)=>void};
export function PasswordSetupView({state,password,confirm,busy,error,notice,preview=false,onPassword,onConfirm,onSubmit}:Props){
 const [showPassword,setShowPassword]=useState(false),[showConfirm,setShowConfirm]=useState(false);
 const longEnough=password.length>=PASSWORD_MIN_LENGTH&&password.length<=PASSWORD_MAX_LENGTH,matches=Boolean(confirm)&&password===confirm;
 return <main className={s.page}><div className={s.wrap}>
  <a className={s.brand} href="/workspace"><BrandLogo surface="login"/></a>
  <section className={s.card} aria-labelledby="setup-title" aria-busy={busy||state==='checking'}>
   <div className={s.icon} data-state={state}>{state==='success'?<CheckCircle2 size={27}/>:state==='invalid'?<Link2Off size={27}/>:<KeyRound size={27}/>}</div>
   <p className={s.kicker}>ACCOUNT SECURITY</p>
   <h1 id="setup-title">{state==='success'?'Your password is ready':state==='invalid'?'Let’s get you a new link':state==='checking'?'Checking your link':state==='unavailable'?'We couldn’t verify your link':state==='uncertain'?'We couldn’t confirm the update':'Create your password'}</h1>
   <p className={s.description}>{state==='success'?'Your password was saved successfully. Sign in to continue to your workspace.':state==='invalid'?'This setup link is invalid, expired or has already been used.':state==='checking'?'Please wait while we securely verify your setup link.':state==='unavailable'?'The connection was interrupted. We could not finish checking your setup link.':state==='uncertain'?'The connection was interrupted while saving. Your password may already have been updated.':'Choose a strong password to keep your workspace account secure.'}</p>
   {state==='checking'&&<div className={s.checking} role="status"><LoaderCircle className={s.spin} size={20}/>Verifying your link…</div>}
   {state==='invalid'&&<><div className={s.help}><strong>What to do next</strong><p>For a new employee invitation, ask your administrator to resend the setup email.</p><p>Already have an account? Select <b>Forgot password?</b> on the sign-in page.</p></div><a className={s.primary} href="/login">Go to sign in<ArrowRight size={18}/></a></>}
   {(state==='unavailable'||state==='uncertain')&&<><div className={s.help}>{state==='uncertain'?'Try signing in with your new password. If it does not work, select Forgot password? to request a fresh link.':'Check your connection and open the latest setup email. If the link has already been used, ask your administrator to resend it.'}</div><a className={s.primary} href="/login">Go to sign in<ArrowRight size={18}/></a></>}
   {state==='ready'&&<form onSubmit={onSubmit} className={s.form}>
    <div className={s.field}><label htmlFor="setup-password">New password</label><div className={s.passwordField}><input id="setup-password" type={showPassword?'text':'password'} autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} value={password} disabled={busy||preview} onChange={e=>onPassword(e.target.value)} aria-describedby="password-rules" placeholder="Create a strong password"/><button type="button" aria-label={showPassword?'Hide new password':'Show new password'} aria-pressed={showPassword} disabled={busy} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></div>
    <div className={s.field}><label htmlFor="setup-confirm">Confirm password</label><div className={s.passwordField}><input id="setup-confirm" type={showConfirm?'text':'password'} autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} value={confirm} disabled={busy||preview} onChange={e=>onConfirm(e.target.value)} aria-describedby="password-rules" aria-invalid={confirm.length>0&&!matches} placeholder="Enter your password again"/><button type="button" aria-label={showConfirm?'Hide confirmed password':'Show confirmed password'} aria-pressed={showConfirm} disabled={busy} onClick={()=>setShowConfirm(!showConfirm)}>{showConfirm?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></div>
    <ul className={s.rules} id="password-rules"><li data-met={longEnough}><Check size={15}/>{longEnough?'Length requirement met':`Use ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters`}</li><li data-met={matches}><Check size={15}/>{matches?'Passwords match':'Enter the same password in both fields'}</li></ul>
    {error&&<p className={s.error} role="alert">{error}</p>}
    <button className={s.primary} disabled={busy||preview}>{busy?<><LoaderCircle className={s.spin} size={18}/>Saving password…</>:<>Save password<ArrowRight size={18}/></>}</button>
    <a className={s.back} href="/login">Back to sign in</a>
   </form>}
   {state==='success'&&<div role="status">{notice&&<p className={s.help}>{notice}</p>}<a className={s.primary} href="/login">Continue to sign in<ArrowRight size={18}/></a></div>}
   <div className={s.security}><ShieldCheck size={16}/><span>Your agency access stays managed by your administrator.</span></div>
  </section>
  <footer className={s.footer}><span>PROBASHLINK</span><a href="/privacy-policy">Privacy Policy</a></footer>
 </div></main>;
}
