'use client';
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, KeyRound, LoaderCircle, Radio, ShieldCheck, RefreshCw, Save } from 'lucide-react';
import { aiRequest, type AiSettings } from './client';
import styles from './ai-center.module.css';
import LiveChannels from './LiveChannels';

const credentialLabels: Record<string,string> = { openai_api_key:'OpenAI API key',gemini_api_key:'Gemini API key',wa_token:'WhatsApp access token',wa_verify_token:'WhatsApp verify token',fb_page_token_1:'Facebook page 1 access token',fb_page_token_2:'Facebook page 2 access token',fb_verify_token:'Facebook verify token',wa_app_secret:'WhatsApp app secret',meta_app_secret:'Facebook / legacy shared app secret',ultramsg_token:'UltraMsg token',ultramsg_webhook_relay_secret:'UltraMsg relay secret' };
export default function Connections({section}:{section:'connect-ai'|'webhook'}) {
  const query=useQuery({queryKey:['ai-center','settings'],queryFn:()=>aiRequest<AiSettings>('settings'),retry:false});
  const [models,setModels]=useState<{id:string;name:string}[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  async function discover(){setBusy(true);setError('');setNotice('');try{const result=await aiRequest<{models:{id:string;name:string}[]}>('models');setModels(result.models);setNotice(`${result.models.length}টি উপলব্ধ model পাওয়া গেছে।`);}catch(error){setError((error as Error).message);}finally{setBusy(false);}}
  async function save(key:string,value:string){setBusy(true);setError('');setNotice('');try{await aiRequest('settings','PATCH',{key,value});await query.refetch();setNotice('সেটিংস সেভ হয়েছে।');}catch(error){setError((error as Error).message);}finally{setBusy(false);}}
  if(query.isPending)return <div className={styles.empty}><LoaderCircle className={styles.spin}/>সংযোগের তথ্য লোড হচ্ছে…</div>;
  if(query.error)return <p className={styles.error} role="alert">{query.error.message}</p>;
  const data=query.data!; const openai=data.settings.ai_provider==='openai', modelKey=openai?'openai_model':'gemini_model', keyName=openai?'openai_api_key':'gemini_api_key';
  return <div className={styles.connectionGrid}>
    <section className={styles.panel}><div className={styles.toolbar}><div><h2>{section==='connect-ai'?(openai?'OpenAI':'Google Gemini'):'Channel connections'}</h2><p>{section==='connect-ai'?'বর্তমান provider ও model পরিচালনা করুন।':'গ্রাহকের বার্তা ও auto-reply-এর সংযোগ পরিচালনা করুন।'}</p></div><button className={styles.secondary} onClick={()=>query.refetch()} aria-label="Refresh connections"><RefreshCw size={17}/></button></div>
      {section==='connect-ai'?<><div className={styles.statusLine}><span className={styles.providerMark}>{openai?'O':'G'}</span><div><strong>{openai?'OpenAI API':'Gemini API'}</strong><p>{data.configured[keyName]?'Key সংরক্ষিত · সংযোগ যাচাই করুন':'Key প্রয়োজন'}</p></div><button className={styles.secondary} disabled={busy||!data.configured[keyName]} onClick={discover}>{busy?<LoaderCircle size={16} className={styles.spin}/>:<Radio size={16}/>}যাচাই করুন</button></div><label className={styles.field}>Model<select value={data.settings[modelKey]||''} disabled={busy||!models.length} onChange={event=>save(modelKey,event.target.value)}><option value={data.settings[modelKey]||''}>{data.settings[modelKey]||'প্রথমে সংযোগ যাচাই করুন'}</option>{models.filter(m=>m.id!==data.settings[modelKey]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><Credential name={keyName} configured={data.configured[keyName]} editable={data.editable&&!data.managed?.includes(keyName)} refresh={()=>query.refetch()}/></>:<>
        <LiveChannels training={data.settings.training_mode==='true'} setTraining={value=>save('training_mode',String(value))}/>
        <ChannelField name="WhatsApp Business Account ID" setting="wa_business_account_id" value={data.settings.wa_business_account_id||''} save={save} busy={busy}/>
        <ChannelField name="WhatsApp phone number ID" setting="wa_phone_id" value={data.settings.wa_phone_id||''} save={save} busy={busy}/>
        {['wa_token','wa_verify_token','wa_app_secret','meta_app_secret','fb_page_token_1','fb_page_token_2','fb_verify_token'].map(key=><Credential key={key} name={key} configured={data.configured[key]} editable={data.editable&&!data.managed?.includes(key)} refresh={()=>query.refetch()}/>)}
      </>}
      {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.success}><Check size={16}/>{notice}</p>}
    </section><aside className={styles.contextPanel}><span className={styles.kicker}>CONNECTION SECURITY</span><h3>নিরাপদ সংযোগ</h3><p>সংরক্ষিত key স্ক্রিনে দেখানো হয় না। নতুন key দিলে আগেরটির জায়গায় সেটি ব্যবহার হবে।</p><div className={styles.securityPoint}><KeyRound size={19}/><span>Key শুধু server থেকে ব্যবহার হয়</span></div><div className={styles.securityPoint}><ShieldCheck size={19}/><span>পরিবর্তনে যাচাইকৃত owner session প্রয়োজন</span></div>{section==='webhook'&&<p>Human takeover থাকলে AI উত্তর বন্ধ থাকবে। বার্তা পাঠানোর আগে channel ও mode আবার যাচাই হবে।</p>}</aside>
  </div>;
}
function ChannelField({name,setting,value,save,busy}:{name:string;setting:string;value:string;save:(key:string,value:string)=>Promise<void>;busy:boolean}){
  const [draft,setDraft]=useState(value);
  return <form className={styles.inlineForm} onSubmit={e=>{e.preventDefault();void save(setting,draft);}}><label className={styles.field}>{name}<input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={150} required autoComplete="off"/></label><button className={styles.secondary} disabled={busy||draft===value}><Save size={16}/>সেভ</button></form>;
}
function Credential({name,configured,editable,refresh}:{name:string;configured:boolean;editable:boolean;refresh:()=>unknown}){
  const [value,setValue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function save(event:FormEvent){event.preventDefault();setBusy(true);setError('');try{await aiRequest('credentials','PATCH',{key:name,value});setValue('');await refresh();}catch(error){setError((error as Error).message);}finally{setBusy(false);}}
  return <details className={styles.credential}><summary><KeyRound size={16}/><span>{credentialLabels[name]}</span><small data-active={configured}>{configured?'Saved':'প্রয়োজন'}</small><ChevronRight size={15}/></summary>{editable?<form onSubmit={save}><label className={styles.field}>নতুন key<input type="password" value={value} onChange={e=>setValue(e.target.value)} autoComplete="new-password" spellCheck={false} minLength={16} maxLength={4096} required placeholder="Key লিখুন"/></label><button className={styles.secondary} disabled={busy||!value}>{busy?<LoaderCircle className={styles.spin} size={16}/>:<Save size={16}/>}নিরাপদে সেভ করুন</button>{error&&<p className={styles.error} role="alert">{error}</p>}</form>:<p>Hosting-এর server secret settings থেকে এই key পরিবর্তন করুন।</p>}</details>;
}
