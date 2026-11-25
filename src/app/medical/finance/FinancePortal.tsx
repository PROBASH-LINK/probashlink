'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import { Landmark, RefreshCw } from 'lucide-react';
import type {FinanceRole,FinanceView} from '@/lib/medical/finance-types';
import {api,errorLabel,FinanceHttpError,roles,titles,type FinanceScope} from './finance-ui';
import Statements from './Statements';
import Operations from './Operations';
import styles from '../partners/partners.module.css';
import finance from './finance.module.css';

const operators = ['maker','checker','poster'];
export default function FinancePortal({scope}:{scope:FinanceScope}) {
  const [data,setData]=useState<FinanceView|null>(null);
  const [activeRole,setActiveRole]=useState<FinanceRole|null>(null);
  const [busy,setBusy]=useState(false);
  const [needLogin,setNeedLogin]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const epoch=useRef(0);
  const locked=useRef(false);
  const keys=useRef(new Map<string,string>());
  const own=scope==='customer'||scope==='partner';
  const load=useCallback(async(round:number)=>{
    let role:FinanceRole;
    if(scope==='customer'||scope==='partner') {
      await api(scope,{action:'finance_access'});role=scope;
    } else {
      const session=await api<{role:FinanceRole|null}>('finance','session');
      if(epoch.current!==round)return;
      setActiveRole(session.role);
      if(!session.role||(scope==='operations'?!operators.includes(session.role):scope!==session.role)) {
        setData(null);setNeedLogin(true);return;
      }
      role=session.role;
    }
    if(epoch.current!==round)return;
    const view=await api<FinanceView>('finance',role);
    if(epoch.current!==round)return;
    if(view.role!==role)throw new FinanceHttpError(403,'scope_mismatch');
    setData(view);setNeedLogin(false);
  },[scope]);
  const fail=useCallback((cause:unknown)=>{
    setData(null);setNeedLogin(cause instanceof FinanceHttpError && [401,403].includes(cause.status));
    setError(errorLabel(cause));
  },[]);
  const reload=useCallback(async()=>{
    const round=++epoch.current;
    if(document.hidden)return;
    setBusy(true);setError('');setNotice('');
    try{await load(round);}catch(cause){if(round===epoch.current)fail(cause);}
    finally{if(round===epoch.current)setBusy(false);}
  },[load,fail]);
  useEffect(()=>{
    const ownedKeys=keys.current;
    const clear=()=>{epoch.current++;setData(null);setNotice('');setError('');};
    const visible=()=>{clear();if(!document.hidden)void reload();};
    const initial=window.setTimeout(()=>void reload(),0);
    document.addEventListener('visibilitychange',visible);
    return()=>{epoch.current+=1;ownedKeys.clear();clearTimeout(initial);document.removeEventListener('visibilitychange',visible);};
  },[reload]);
  function command(action:(key:string)=>Promise<void>,signature:string,message:string) {
    if(locked.current||document.hidden)return;
    locked.current=true;const round=++epoch.current;
    setBusy(true);setError('');setNotice('');
    const key=keys.current.get(signature)??crypto.randomUUID();keys.current.set(signature,key);
    void (async()=>{
      try{
        await action(key);
        if(round!==epoch.current)return;
        keys.current.delete(signature);
        await load(round);
        if(round===epoch.current)setNotice(message);
      }catch(cause){
        if(round!==epoch.current)return;
        if(cause instanceof FinanceHttpError && [401,403].includes(cause.status))fail(cause);
        else setError(errorLabel(cause));
      }finally{locked.current=false;if(round===epoch.current)setBusy(false);}
    })();
  }
  function enter(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const field=e.currentTarget.elements.namedItem('grant');
    if(!(field instanceof HTMLInputElement)||!field.value)return;
    const code=field.value;field.value='';
    command(async()=>{await api('finance',{action:'operator',code});},'operator-session','অনুমোদিত নমুনা সেশন খোলা হয়েছে।');
  }
  return <>
    <nav className={styles.nav} aria-label="অর্থ বিভাগ">
      <Link prefetch={false} href={scope==='customer'?'/medical/customer':scope==='partner'?'/medical/partners/dashboard':'/medical'}>নিজের পোর্টালে ফিরুন</Link>
      {!own&&scope!=='operations'&&<Link prefetch={false} href="/medical/finance/operations">অর্থ কার্যক্রম</Link>}
    </nav>
    <header className={finance.ledgerHead}>
      <span className={finance.ledgerMark} aria-hidden="true"><Landmark/></span>
      <h1 className={finance.title}>{titles[scope]}</h1>
      <button type="button" className={finance.refresh} disabled={busy} onClick={reload}><RefreshCw aria-hidden="true" size={17}/>সর্বশেষ হিসাব দেখুন</button>
    </header>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {notice&&<p role="status" className={styles.notice}>{notice}</p>}
    <div className={styles.actions}>
      {!own&&activeRole&&<button type="button" className={styles.link} disabled={busy} onClick={()=>command(async()=>{
        await api('finance',{action:'end'});setData(null);setActiveRole(null);keys.current.clear();
      },'end','অর্থ বিভাগের নমুনা সেশন শেষ হয়েছে।')}>অর্থ সেশন শেষ করুন</button>}</div>
    {!data&&busy&&<p role="status">অনুমোদিত হিসাব আনা হচ্ছে…</p>}
    {needLogin&&(own?<p className={styles.notice}>{scope==='customer'?'গ্রাহক পোর্টাল':'পার্টনার পোর্টাল'} থেকে নিজের নমুনা সেশন চালু করে ফিরে আসুন।</p>:
      activeRole?<p className={styles.notice}>এই সেশনের দায়িত্ব {roles[activeRole]}। এখানে প্রয়োজনীয় দায়িত্বের জন্য আলাদা ব্রাউজার প্রোফাইলে প্রবেশ করুন।</p>:
      <form onSubmit={enter} className={styles.card+' '+finance.access}><h2>স্থানীয় অর্থ বিভাগে প্রবেশ</h2><label>অর্থ দায়িত্বের একবারের কোড<input required autoComplete="off" type="password" name="grant" spellCheck={false}/></label>
        <button className={styles.primary} disabled={busy}>অর্থ বিভাগে প্রবেশ করুন</button></form>)}
    {data&&<><p className={finance.assignment}>বর্তমান দায়িত্ব · {roles[data.role]}</p>
      {scope==='operations'&&<Operations {...{data,busy,command}}/>}
      <Statements {...{data,busy,command}}/>
      {(scope==='master'||scope==='manager')&&<Operations {...{data,busy,command}}/>}</>}
  </>;
}
