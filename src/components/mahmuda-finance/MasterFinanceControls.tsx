'use client';
import {useState} from 'react';
import MasterPolicyEditor from './MasterPolicyEditor';
import MasterAccountingReview from './MasterAccountingReview';
import type {FinanceCommand,FinanceSnapshot} from './types';
import s from './finance.module.css';
export default function MasterFinanceControls({data,command}:{data:FinanceSnapshot;command:FinanceCommand}){
 const [section,setSection]=useState<'policy'|'review'>('policy');
 if(!data.context.isMaster)return null;
 return <><div className={s.notice}>শুধু Master-এর নিয়ন্ত্রণ। নতুন নীতি পুরোনো চুক্তি বদলায় না; সংশোধন ও ফেরত প্রমাণসহ আলাদা ইতিহাসে সংরক্ষিত হয়।</div><nav className={s.tabs} aria-label="Master হিসাব নিয়ন্ত্রণ"><button aria-pressed={section==='policy'} onClick={()=>setSection('policy')}>ভবিষ্যৎ রেট ও নীতি</button><button aria-pressed={section==='review'} onClick={()=>setSection('review')}>সংশোধন ও ব্যতিক্রমী ফেরত</button></nav>{section==='policy'?<MasterPolicyEditor data={data} command={command}/>:<MasterAccountingReview data={data} command={command}/>}</>;
}
