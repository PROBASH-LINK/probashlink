'use client';
import {useQuery} from '@tanstack/react-query';
import {Activity,LoaderCircle} from 'lucide-react';
import {aiRequest} from './client';
import styles from './ai-center.module.css';
type Health={checked_at:string;can_send_message:string;entities:{entity_type:string;id?:string;can_send_message:string;errors:{code?:number;description:string;solution:string}[]}[]};
export default function WhatsAppHealth(){
  const query=useQuery({queryKey:['ai-center','whatsapp-health'],queryFn:()=>aiRequest<Health>('whatsapp-health'),enabled:false,retry:false});
  return <div className="min-w-0">
    <button className={styles.secondary} disabled={query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?<LoaderCircle className={styles.spin} size={15}/>:<Activity size={15}/>}WhatsApp delivery health</button>
    {query.error&&<p role="alert" className={styles.error}>{query.error.message}</p>}
    {query.data&&<div className="mt-3 space-y-2 text-xs leading-relaxed break-words text-ink-slate-700" role="status">
      <strong className={query.data.can_send_message==='BLOCKED'?'text-ink-red-700':'text-ink-slate-800'}>Meta: {query.data.can_send_message}</strong>
      {query.data.entities.filter(e=>e.can_send_message!=='AVAILABLE').map((e,i)=><div key={`${e.entity_type}-${i}`}><b>{e.entity_type} · {e.can_send_message}</b>{e.id&&<p className="font-mono text-ink-slate-500">ID {e.id}</p>}{e.errors.map((error,index)=><p key={index}>{error.code?`${error.code} · `:''}{error.description} {error.solution}</p>)}</div>)}
      <p className="text-ink-slate-500">যাচাই: {new Date(query.data.checked_at).toLocaleTimeString()}। AVAILABLE হলেও প্রতিটি মেসেজের delivery report আলাদাভাবে প্রযোজ্য।</p>
    </div>}
  </div>;
}
