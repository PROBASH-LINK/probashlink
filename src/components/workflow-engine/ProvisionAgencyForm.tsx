'use client';
import {useState,type FormEvent} from 'react';
import {parseProvision,type AgencyCard,type StageCount} from '@/lib/workflow-engine/contracts';
import {sampleProvisionedAgency} from '@/lib/workflow-engine/sample-data';
import type {EngineMode} from '@/lib/workflow-engine/server-types';
import {describeError,EngineRequestError,postEngine,requestId,useBoardText} from './shared';
import s from './workflow-engine.module.css';

const zero=():StageCount=>({pending:0,scheduled:0,inProgress:0,done:0,failed:0,notApplicable:0,open:0,overdue:0,stuck:0,expiring:0});

/** The one Organization form: a registry row, the Sprint 12 access row and the engine config in one Master command.
 * In the sample preview it only adds a card locally and says so. */
export default function ProvisionAgencyForm({mode='live',existing=[],catalogKeys=[],onProvisioned}:{mode?:EngineMode;existing?:AgencyCard[];catalogKeys?:string[];onProvisioned?:(agency:AgencyCard)=>void}){
 const {t}=useBoardText();
 const [message,setMessage]=useState<{tone:'green'|'red'|'muted';text:string}|null>(null);
 const [saving,setSaving]=useState(false);
 const [request,setRequest]=useState(requestId);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget;
  const data=new FormData(form);
  const input={slug:String(data.get('slug')??'').trim().toLowerCase(),name:String(data.get('name')??'').trim(),license:String(data.get('license')??'').trim()||null,
   brandColor:data.get('brandColorOn')==='on'?String(data.get('brandColor')??'').trim()||null:null,logoUrl:String(data.get('logoUrl')??'').trim()||null,kind:(String(data.get('kind')??'')||null) as 'recruiting'|'travel'|null};
  setSaving(true);setMessage(null);
  try{
   if(mode==='sample'){
    if(!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(input.slug)||['all','new','demo','master','central'].includes(input.slug))throw new EngineRequestError(400,'INVALID_AGENCY_SLUG');
    if(!input.name)throw new EngineRequestError(400,'AGENCY_NAME_REQUIRED');
    const card=sampleProvisionedAgency(existing,input);
    onProvisioned?.(card);
    setMessage({tone:'muted',text:t('নমুনা বোর্ডে যোগ হলো। এটা Central-এ সংরক্ষিত হয়নি (Preview, sample data)।','Added to the sample board. Nothing was saved to Central (preview, sample data).')});
   }else{
    const result=parseProvision(await postEngine({action:'provision',...input,requestId:request}));
    const counts:Record<string,StageCount>={};
    for(const key of catalogKeys)counts[key]=zero();
    onProvisioned?.({...result.agency,counts});
    setMessage({tone:'green',text:result.created?t('প্রতিষ্ঠান যোগ হয়েছে। Workflow board-এ এখনই দেখা যাবে; rate ঠিক করা বাকি।','Organization added. It is on the Workflow board now; rates are still to be set.'):t('এই ID আগে থেকেই আছে; কিছু বদলানো হয়নি।','This ID already exists; nothing was changed.')});
   }
   form.reset();setRequest(requestId());
  }catch(error){
   setMessage({tone:'red',text:error instanceof EngineRequestError?describeError(error.code,t):t('সংরক্ষণ নিশ্চিত হয়নি। একই তথ্য দিয়ে আবার চেষ্টা করুন।','The save is unconfirmed. Retry with the same details.')});
  }finally{setSaving(false);}
 }
 return <section className={s.panel} aria-labelledby="provision-agency-title">
  <div className={s.panelHead}><div><h2 id="provision-agency-title">{t('নতুন প্রতিষ্ঠান','New organization')}</h2><p>{t('যোগ করলেই Workflow, stage আর Services-এ চলে আসে; কোনো code বা redeploy লাগে না।','Added once, it appears in Workflow, stages and Services; no code or redeploy.')}</p></div></div>
  <form onSubmit={submit} className={s.form}>
   <label className={s.field}>{t('ID (slug)','ID (slug)')}<input name="slug" required maxLength={60} pattern={String.raw`[a-z][a-z0-9]*(\x2d[a-z0-9]+)*`} placeholder="new-agency" autoComplete="off"/></label>
   <label className={s.field}>{t('নাম','Name')}<input name="name" required maxLength={120} autoComplete="off"/></label>
   <label className={s.field}>{t('লাইসেন্স (ঐচ্ছিক)','License (optional)')}<input name="license" maxLength={80} placeholder="RL-0000" autoComplete="off"/></label>
   <label className={s.field}>{t('ধরন (ঐচ্ছিক)','Kind (optional)')}<select name="kind" defaultValue=""><option value="">{t('— এখন নয় —','— not now —')}</option><option value="recruiting">{t('রিক্রুটিং','Recruiting')}</option><option value="travel">{t('ট্রাভেল','Travel')}</option></select></label>
   <label className={s.field}>{t('লোগো URL (ঐচ্ছিক)','Logo URL (optional)')}<input name="logoUrl" maxLength={500} placeholder="https://…" autoComplete="off"/></label>
   <label className={s.field}>{t('রং (ঐচ্ছিক)','Colour (optional)')}<span className={s.meta}><input type="checkbox" name="brandColorOn"/><input type="color" name="brandColor" defaultValue="#00c8e8" aria-label={t('ব্র্যান্ডের রং','Brand colour')}/></span></label>
   <div className={`${s.wide} ${s.actions}`}><button className={s.primary} disabled={saving} type="submit">{saving?t('যোগ হচ্ছে…','Adding…'):t('প্রতিষ্ঠান যোগ করুন','Add organization')}</button></div>
  </form>
  {message&&<p className={s.status} role="status" data-tone={message.tone==='muted'?undefined:message.tone}>{message.text}</p>}
 </section>;
}
