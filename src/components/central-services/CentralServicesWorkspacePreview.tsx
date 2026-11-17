'use client';
import Link from 'next/link';
import {useState} from 'react';
import type {CompanyId} from '@/lib/companies/catalog';
import CentralServicesWorkspace from './CentralServicesWorkspace';
import {createSyntheticWorkspaceTransport} from './synthetic-workspace-transport';
import s from './central-services.module.css';
export default function CentralServicesWorkspacePreview({company,mode}:{company:CompanyId;mode:'office'|'master'}){
 const [generation,setGeneration]=useState(0);
 return <Preview key={`${company}:${mode}:${generation}`} company={company} mode={mode} reset={()=>setGeneration(n=>n+1)}/>;
}
function Preview({company,mode,reset}:{company:CompanyId;mode:'office'|'master';reset:()=>void}){
 const [armed,setArmed]=useState(false);
 const [simulation]=useState(()=>{let loseNext=false;return {transport:createSyntheticWorkspaceTransport(mode,()=>{if(!loseNext)return false;loseNext=false;setArmed(false);return true;}),arm:()=>{loseNext=true;}};});
 const path='/upgrade-preview/central-services/workspace';
 return <>
  <aside className={s.syntheticBanner} role="note"><div><strong>SYNTHETIC PREVIEW · আসল workspace forms</strong><span>সব নাম, পাসপোর্ট, ফি ও ফল নমুনা। কোনো database, provider, আসল record বা browser storage ব্যবহার হচ্ছে না। এটি UI পরীক্ষা; live authorization-এর প্রমাণ নয়।</span></div><div className={s.actionRow}><Link href={`${path}?company=${company}&mode=office`}>Office view</Link><Link href={`${path}?company=${company}&mode=master`}>Master view</Link><button onClick={()=>{simulation.arm();setArmed(true);}} disabled={armed}>{armed?'পরের response হারানোর নমুনা প্রস্তুত':'পরের save-এর response হারান'}</button><button onClick={reset}>নমুনা reset</button></div><small>Upload পরীক্ষায় শুধু sample- নামের PDF/JPG/PNG দিন। Download ও বাস্তব notification বন্ধ।</small></aside>
  <CentralServicesWorkspace company={company} mode={mode} transport={simulation.transport} previewBase={path}/>
 </>;
}
