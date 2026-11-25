'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {KeyRound} from 'lucide-react';
import type {MedicalRole} from '@/lib/medical/foundation';
import type {Language, Order} from './medical-navigation';
import DocumentWorkspace from './partners/documents/DocumentWorkspace';
import Documents from './DocumentCommandPanels';
import {documentError} from './partners/documents/document-ui';
import {request,type Session} from './partners/partner-api';
import styles from './document-workspace.module.css';

type Props={area:'requirements'|'verification';lang:Language;role:MedicalRole;orders:readonly Order[]};

export default function MedicalDocumentWorkspace(props:Props) {
  const {role,lang}=props;
  const managerView=role==='manager'||role==='master';
  const [session,setSession]=useState<Session|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const tx=(en:string,bn:string)=>lang==='bn'?bn:en;
  useEffect(()=>{
    if(!managerView) return;
    let generation=0;
    let timer:ReturnType<typeof setTimeout>;
    const check=async()=>{
      const epoch=++generation; clearTimeout(timer); setSession(null);
      if(document.hidden)return;
      try{
        const {session:active}=await request<{session:Session}>('session');
        if(epoch!==generation||document.hidden)return;
        if(active.active&&active.expiresAt&&Date.parse(active.expiresAt)>Date.now()){
          setSession(active);
          timer=setTimeout(()=>setSession(null),Date.parse(active.expiresAt)-Date.now());
        }
      }catch(e){if(epoch===generation)setError(documentError(e));}
    };
    void check();
    document.addEventListener('visibilitychange',check);
    return ()=>{generation++;clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
  },[managerView,attempt]);
  async function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const input=event.currentTarget.elements.namedItem('managerCode');
    if(busy||!(input instanceof HTMLInputElement)||!input.value)return;
    const code=input.value;input.value='';setBusy(true);setError('');
    try{await request({action:'manager',code});setAttempt(n=>n+1);}
    catch(e){setError(documentError(e));}finally{setBusy(false);}
  }
  if(managerView&&session?.role==='manager'&&session.expiresAt) return <DocumentWorkspace role="manager" key={session.expiresAt} expiresAt={session.expiresAt}
    command={props}/>;
  const access=managerView&&(!session?<form onSubmit={signIn} className={styles.entry}>
      <label><span><KeyRound size={16}/>{tx('Local manager access code','স্থানীয় ম্যানেজারের একবারের কোড')}</span>
        <input type="password" name="managerCode" required autoComplete="off" spellCheck={false}/></label>
      <button disabled={busy} type="submit">{tx('Open manager session','ম্যানেজার সেশনে প্রবেশ করুন')}</button>
    </form>:<p>{tx('This browser session belongs to another role.','এই ব্রাউজারের সেশন অন্য ভূমিকার।')}</p>);
  const inPanel=props.area==='verification';
  return <div className={styles.root}>
    <Documents {...props} rows={null} onChange={()=>{}} allowReview={false} access={inPanel?<>{access}{error&&<p role="alert">{error}</p>}</>:undefined}/>
    {!inPanel&&access}
    {!inPanel&&error&&<p role="alert">{error}</p>}
  </div>;
}
