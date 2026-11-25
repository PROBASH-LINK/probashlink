'use client';

import Link from 'next/link';
import {useState,type ReactNode} from 'react';
import {Camera, Check, CircleDot, ClipboardList, KeyRound, MessageSquareText, Minus, Plus, X, FileCheck2, FileClock, FileLock2, Files, IdCard, ImageIcon, ListFilter, ScanSearch, ShieldCheck, FileX2, RefreshCw, AlertTriangle} from 'lucide-react';
import type {MedicalRole} from '@/lib/medical/foundation';
import type {DocumentSlot, DocumentTaskView} from '@/lib/medical/document-types';
import {requiredDocumentKinds} from '@/lib/medical/task';
import {documentLabels} from './document-labels';
import type {Language, Order} from './medical-navigation';
import PrivateReview from './partners/documents/PrivateReview';
import {slotLabels} from './partners/documents/document-ui';
import styles from './document-workspace.module.css';

type Area='requirements'|'verification';
type Props={area:Area;lang:Language;role:MedicalRole;orders:readonly Order[]};
const icons={passport_scan:IdCard,passport_size_photo:ImageIcon,guided_camera_photo:Camera};
const englishStatus: Record<DocumentSlot['status'],string> = {
  missing:'Missing',uploading:'Uploading',uploaded:'Uploaded',quarantined:'Quarantined',validation_pending:'Validation pending',
  verification_pending:'Pending review',verified:'Verified',rejected:'Rejected',replacement_required:'Correction required',superseded:'Superseded',
};
const status=(slot:DocumentSlot,lang:Language)=>lang==='bn'?slotLabels[slot.status]:englishStatus[slot.status];
const reviewGroups={
  all:['All statuses','সব অবস্থা'],pending:['Pending review','যাচাই বাকি'],verified:['Verified','যাচাইকৃত'],
  correction:['Needs attention','ব্যবস্থা প্রয়োজন'],
} as const;
const needsAttention=(s:DocumentSlot)=>['rejected','replacement_required','quarantined'].includes(s.status);
const number=(n:number,lang:Language)=>n.toLocaleString(lang==='bn'?'bn-BD':'en-GB');

function Counters({rows,area,lang,orders}:Pick<Props,'area'|'lang'|'orders'>&{rows:DocumentTaskView[]|null}){
  const tx=(a:string,b:string)=>lang==='bn'?b:a;
  const slots=rows?.flatMap(r=>r.slots);
  const review=area==='verification';
  const stats=[
    {name:review?tx('Submitted revisions','জমা নথি'):tx('Orders in scope','আওতাধীন অর্ডার'),value:review?slots?.filter(s=>s.revision>0).length:(rows?.length??orders.length),Icon:Files},
    {name:tx('Pending review','যাচাই বাকি'),value:slots?.filter(s=>s.status==='verification_pending').length,Icon:FileClock},
    {name:tx('Verified revisions','যাচাইকৃত নথি'),value:slots?.filter(s=>s.status==='verified').length,Icon:FileCheck2},
    {name:review?tx('Rejected','প্রত্যাখ্যাত'):tx('Missing documents','অনুপস্থিত নথি'),value:slots?.filter(s=>s.status===(review?'rejected':'missing')).length,Icon:FileX2},
    ...(review?[{name:tx('Correction required','সংশোধন প্রয়োজন'),value:slots?.filter(s=>s.status==='replacement_required').length,Icon:RefreshCw}]:[]),
  ];
  const orderedStats=review?stats:[stats[0],stats[2],stats[1],stats[3]];
  return <dl className={styles.kpis} data-review={review}>{orderedStats.map(({name,value,Icon})=><div key={name}><dt><Icon aria-hidden="true" size={20}/>{name}</dt><dd>{value===undefined?'—':number(value,lang)}</dd></div>)}</dl>;
}

export default function Documents({rows,area,lang,orders,role,onChange,allowReview,refresh,access}:Props&{
  rows:DocumentTaskView[]|null;onChange:()=>void;allowReview:boolean;refresh?:ReactNode;access?:ReactNode;
}){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<keyof typeof reviewGroups>('all');
  const [chosen,setChosen]=useState('');
  const [chosenKind,setChosenKind]=useState('');
  const tx=(a:string,b:string)=>lang==='bn'?b:a;
  const review=area==='verification';
  const current=rows?.filter(row=>row.state!=='unavailable')??[];
  const q=query.trim().toLowerCase();
  const matches=(slot:DocumentSlot)=>filter==='all'||(filter==='pending'&&slot.status==='verification_pending')||
    (filter==='verified'&&slot.status==='verified')||(filter==='correction'&&needsAttention(slot));
  const tasks=current.filter(t=>t.orderId.toLowerCase().includes(q)&&t.slots.some(matches));
  const selected=tasks.find(t=>t.offerId===chosen)??tasks[0];
  const slots=selected?.slots.filter(matches)??[];
  const slot=slots.find(s=>s.kind===chosenKind)??slots.find(s=>s.status==='verification_pending')??slots[0];
  const search=<label className={styles.field}><span>{tx('Order reference','অর্ডার রেফারেন্স')}</span><input type="search" value={query}
    onChange={e=>setQuery(e.target.value)} placeholder={tx('Search order reference','অর্ডার নম্বর খুঁজুন')}/></label>;
  const filterField=<label className={styles.field}><span>{tx('Document status','নথির অবস্থা')}</span><select value={filter}
    onChange={e=>setFilter(e.target.value as keyof typeof reviewGroups)}>{Object.entries(reviewGroups).map(([id,label])=><option key={id} value={id}>{label[lang==='bn'?1:0]}</option>)}</select></label>;
  function chooseTask(offer:string){setChosen(offer);setChosenKind('');}
  const wait=tx('Reviewer access is required to read document status.','নথির অবস্থা দেখতে পর্যালোচকের অনুমতি প্রয়োজন।');
  const recordRows=rows?tasks.map(t=>({id:t.orderId,task:t})):orders.filter(o=>o.id.toLowerCase().includes(q)).map(o=>({id:o.id,task:null}));
  const slotPicker=(<div className={styles.slotList}>{slots.map(s=>{const Icon=icons[s.kind];return <button className={styles.slot} type="button" key={s.kind} aria-pressed={s.kind===slot?.kind}
          aria-label={documentLabels[s.kind][lang]+' · '+status(s,lang)} title={documentLabels[s.kind][lang]+' · '+status(s,lang)} onClick={()=>setChosenKind(s.kind)}><Icon size={20}/><span>{s.kind==='guided_camera_photo'?tx('Guided photo','নির্দেশিত ছবি'):documentLabels[s.kind][lang]}</span></button>})}</div>);
  return <div className={styles.root}>
    <Counters {...{area,lang,orders}} rows={rows?current:null}/>
    {!review&&<div className={styles.matrixLayout}><section className={styles.panel}>
      <h3><ClipboardList size={21}/>{tx('Order document matrix','অর্ডারভিত্তিক নথির তালিকা')}{refresh}</h3>
      <div className={styles.filters}>{search}{rows&&filterField}</div>
      <div className={styles.tablebox}><table><thead><tr><th>{tx('Order','অর্ডার')}</th>{requiredDocumentKinds.map(k=><th key={k}>{documentLabels[k][lang]}</th>)}
        <th>{tx('Missing','অনুপস্থিত')}</th><th>{tx('Verified','যাচাইকৃত')}</th></tr></thead>
        <tbody>{recordRows.map(({id,task})=>{
          const verified=task?.slots.filter(s=>s.status==='verified').length;
          return <tr key={task?.offerId??id}><th scope="row"><bdi>{id}</bdi></th>
            {requiredDocumentKinds.map(kind=>{const s=task?.slots.find(s=>s.kind===kind);return <td data-label={documentLabels[kind][lang]} key={kind}>
              <span className={styles.status} data-state={s?.status}>{s?status(s,lang):tx('Not disclosed','অপ্রদর্শিত')}</span></td>;})}
            <td data-label={tx('Missing','অনুপস্থিত')}>{task?number(task.slots.filter(s=>s.status==='missing').length,lang):'—'}</td>
            <td data-label={tx('Verified','যাচাইকৃত')}>{verified!==undefined?<><b>{number(verified,lang)} / {number(3,lang)}</b><progress max={3} value={verified} aria-label={tx('Verified document progress','যাচাইকৃত নথির অগ্রগতি')}/></>:'—'}</td>
          </tr>})}</tbody></table></div>
      {!recordRows.length&&<p className={styles.empty}>{tx('No matching orders in this view.','এই তালিকায় মিলযুক্ত অর্ডার নেই।')}</p>}
      {!rows&&<p className={styles.note}>{tx('Order references come from the local sample. Document counts are undisclosed.','অর্ডার রেফারেন্স স্থানীয় নমুনার। নথির হিসাব অপ্রদর্শিত।')}</p>}
    </section><aside className={styles.sideStack}><section className={styles.panel}><h3><Files size={20}/>{tx('Required checklist','প্রয়োজনীয় নথি')}</h3>
      {requiredDocumentKinds.map(k=>{const Icon=icons[k];return <div className={styles.item} key={k}><Icon size={20}/><div><strong>{documentLabels[k][lang]}</strong>
        {k==='guided_camera_photo'&&<small>{tx('Camera capture or gallery upload','ক্যামেরা অথবা গ্যালারি থেকে জমা')}</small>}</div></div>})}
      </section>{rows&&<section className={styles.panel}><h3><AlertTriangle size={20}/>{tx('Missing documents','অনুপস্থিত নথি')}</h3>{current.some(t=>t.slots.some(s=>s.status==='missing'))?current.filter(t=>t.slots.some(s=>s.status==='missing')).slice(0,5).map(t=><div className={styles.missingRow} key={t.offerId}><bdi>{t.orderId}</bdi><small>{t.slots.filter(s=>s.status==='missing').map(s=>documentLabels[s.kind][lang]).join(', ')}</small></div>):<p className={styles.note}>{tx('No missing documents in this view.','এই তালিকায় কোনো নথি অনুপস্থিত নেই।')}</p>}</section>}
      {allowReview&&<Link className={styles.link} prefetch={false} href={'/medical?role='+role+'&area=verification&lang='+lang}>{tx('Review and request corrections','যাচাই ও সংশোধনের অনুরোধ')}</Link>}
    </aside></div>}
    {review&&<div className={styles.reviewLayout}>
      <section className={styles.panel}><h3><ListFilter size={20}/>{tx('Verification queue','যাচাইয়ের তালিকা')}{refresh}</h3>
        {rows&&<div className={styles.filters}>{search}{filterField}</div>}
        {tasks.map(t=><button type="button" key={t.offerId} aria-pressed={selected?.offerId===t.offerId} className={styles.queueItem} onClick={()=>chooseTask(t.offerId)}>
          <span className={styles.queueGlyph}><Files size={18}/></span><span><bdi>{t.orderId}</bdi><small>{tx('Pending review','যাচাই বাকি')} · {number(t.slots.filter(s=>s.status==='verification_pending').length,lang)}</small></span></button>)}
        {!rows&&<>{search}
          <div className={styles.chips} aria-hidden="true">{Object.values(reviewGroups).map(([en,bn],i)=><span key={en} data-active={i===0||undefined}>{tx(en,bn)}</span>)}</div>
          {recordRows.map(({id})=><div key={id} className={styles.queueItem+' '+styles.queueLocked}>
            <span className={styles.queueGlyph}><Files size={18}/></span><span><bdi>{id}</bdi><small>{tx('Status undisclosed','অবস্থা অপ্রদর্শিত')}</small></span>
            <KeyRound size={16} aria-hidden="true" className={styles.queueLock}/></div>)}
          <p className={styles.note}>{wait}</p></>}
        {rows&&!tasks.length&&<p className={styles.empty}>{tx('No matching tasks.','মিলযুক্ত কাজ নেই।')}</p>}

      </section>
      {selected&&slot?<PrivateReview split role="manager" lang={lang} key={[selected.offerId,slot.kind,slot.revision,slot.status].join(':')}
        selector={slotPicker} orderId={selected.orderId} offerId={selected.offerId} slot={slot} onChange={onChange}/>:<>
        <section className={styles.panel}>
          <div className={styles.viewerTitle}><span className={styles.viewerIcon}><ScanSearch size={22}/></span>
            <div><h3>{tx('Secure preview','সুরক্ষিত নথির প্রিভিউ')}</h3>
              <small>{rows?tx('Choose a revision from the queue.','তালিকা থেকে একটি সংস্করণ বেছে নিন।'):tx('Opens only inside an authorized reviewer session.','শুধু অনুমোদিত পর্যালোচকের সেশনে খোলে।')}</small></div></div>
          <div className={styles.slotList} role="list" aria-label={tx('Required documents','প্রয়োজনীয় নথি')}>
            {requiredDocumentKinds.map(k=>{const Icon=icons[k];return <span role="listitem" className={styles.slot+' '+styles.slotIdle} key={k}><Icon size={20} aria-hidden="true"/>
              <span>{k==='guided_camera_photo'?tx('Guided photo','নির্দেশিত ছবি'):documentLabels[k][lang]}</span></span>;})}
          </div>
          <div className={styles.viewerBar} aria-hidden="true"><span>1 / 1</span><span className={styles.viewerTools}><Minus size={16}/><b>100%</b><Plus size={16}/></span></div>
          <div className={styles.lockedStage}>
            <div className={styles.lockedCard}><FileLock2 size={56} aria-hidden="true"/>
              <strong>{tx('Private document','ব্যক্তিগত নথি')}</strong>
              <p>{tx('Select an authorized document revision to inspect it.','অনুমোদিত নথির বর্তমান সংস্করণ বেছে নিন।')}</p></div>
          </div>
        </section>
        <aside className={styles.sideStack}>
          <section className={styles.panel}><h3><ShieldCheck size={20}/>{tx('Review and evidence','সিদ্ধান্ত ও প্রমাণ')}</h3>
            <div className={styles.decisionPreview} aria-hidden="true">
              <span data-decision="verify"><Check size={18}/>{tx('Accept','যাচাই গ্রহণ')}</span>
              <span data-decision="reject"><X size={18}/>{tx('Reject','প্রত্যাখ্যান')}</span></div>
            <p className={styles.note}>{tx('Decision, recorded reason and evidence appear for the selected revision.','নির্বাচিত নথির সংস্করণে সিদ্ধান্ত, নথিভুক্ত কারণ ও প্রমাণ দেখা যাবে।')}</p>
            {access}
          </section>
          <section className={styles.panel}><h3><MessageSquareText size={20}/>{tx('Revision record','সংস্করণের রেকর্ড')}</h3>
            <ol className={styles.timeline}>
              {[['Submitted','জমা'],['Under review','পর্যালোচনায়'],['Decision','সিদ্ধান্ত'],['Completed','সম্পন্ন']].map(([en,bn])=>
                <li key={en}><CircleDot size={18} aria-hidden="true"/><span>{tx(en,bn)}<small>—</small></span></li>)}
            </ol>
            <p className={styles.note}>{tx('Dates appear from the recorded revision only.','তারিখ শুধু নথিভুক্ত সংস্করণ থেকে দেখানো হয়।')}</p>
          </section>
        </aside></>}
    </div>}
  </div>;
}
