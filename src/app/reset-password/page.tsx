'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {createClient} from '@/utils/supabase/client';
import {oauthCallbackCode} from '@/lib/security/google-login';
import {passwordSetupValidation,passwordSaveError,withSetupDeadline} from '@/lib/security/password-setup';
import {PasswordSetupView,type SetupState} from '@/components/auth/PasswordSetupView';

export default function ResetPassword(){
 const started=useRef(false),saving=useRef(false);
 const [state,setState]=useState<SetupState>('checking'),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
 useEffect(()=>{
  if(started.current)return;started.current=true;
  const pkceCode=oauthCallbackCode(window.location.href);
  const fragment=new URLSearchParams(window.location.hash.slice(1));
  const access=fragment.get('access_token'),refresh=fragment.get('refresh_token');
  const recovery=['recovery','invite'].includes(fragment.get('type')||'');
  // Remove credentials before any asynchronous work; never retain them for retries.
  window.history.replaceState(null,'',window.location.pathname);
  void withSetupDeadline((async()=>{
   const client=await createClient();
   if(pkceCode||(recovery&&access&&refresh)){
    const result=pkceCode?await client.auth.exchangeCodeForSession(pkceCode):await client.auth.setSession({access_token:access!,refresh_token:refresh!});
    if(result.error)throw result.error;
   }else{
    // A pending invited employee may return here after a refresh/direct dashboard attempt.
    // Only server-owned onboarding state permits resuming without another invite token.
    const verified=await client.auth.getUser();
    if(verified.error||!verified.data.user)throw Error('INVALID_LINK');
    const pending=await client.rpc('app_employee_onboarding_status');
    if(pending.error||pending.data!=='pending')throw Error('INVALID_LINK');
   }
   const verified=await client.auth.getUser();
   if(verified.error)throw verified.error;
   if(!verified.data.user)throw Error('INVALID_LINK');
  })()).then(()=>setState('ready')).catch(e=>setState(e?.message==='INVALID_LINK'||[400,401,403].includes(e?.status)?'invalid':'unavailable'));
 },[]);
 async function submit(event:FormEvent){
  event.preventDefault();
  if(state!=='ready'||saving.current)return;
  const validation=passwordSetupValidation(password,confirm);setError(validation);if(validation)return;
  saving.current=true;setBusy(true);
  let updateStarted=false;
  try{
   const client=await withSetupDeadline(createClient());
   updateStarted=true;
   const result=await withSetupDeadline(client.auth.updateUser({password}));
   if(result.error)throw result.error;
   setPassword('');setConfirm('');setState('success');
   // A sign-out failure must not report a successfully saved password as failed.
   try{const logout=await withSetupDeadline(client.auth.signOut({scope:'global'}),8000);if(logout.error)throw logout.error;}
   catch{setNotice('Your password is saved, but sign-out could not finish. If your previous session remains open, sign out before signing in again.');}
  }catch(e){
   if(updateStarted&&(e instanceof TypeError||(e as Error)?.message==='SETUP_TIMEOUT'||(e as Error)?.name==='AuthRetryableFetchError')){setPassword('');setConfirm('');setState('uncertain');}
   else setError(passwordSaveError(e));
  }finally{saving.current=false;setBusy(false);}
 }
 return <PasswordSetupView state={state} password={password} confirm={confirm} busy={busy} error={error} notice={notice} onPassword={value=>{setPassword(value);setError('');}} onConfirm={value=>{setConfirm(value);setError('');}} onSubmit={submit}/>;
}
