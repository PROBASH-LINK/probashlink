'use client';
import {useId,useRef} from 'react';
import {Phone,X} from 'lucide-react';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';

/** No wa.me/tel fallback: this control truthfully describes the unconnected API. */
export function WhatsAppCallingInfo({apiCalling=false,settingsEntry=false}:{apiCalling?:boolean;settingsEntry?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 if(apiCalling)return <button type="button" className={styles.icon} aria-label="WhatsApp voice call" title="WhatsApp voice call" onClick={()=>window.dispatchEvent(new Event('alislah-call-open'))}><Phone size={21}/></button>;
 return <>
  <button type="button" className={settingsEntry?undefined:styles.icon} aria-label="WhatsApp API calling status" title="WhatsApp API calling · setup required" onClick={()=>dialog.current?.showModal()}><Phone size={settingsEntry?23:21}/>{settingsEntry&&<span><strong>WhatsApp calls</strong><small>Calling setup required</small></span>}</button>
  <dialog ref={dialog} className={styles.toolDialog} aria-labelledby={titleId}>
   <header><h2 id={titleId}>WhatsApp API calls</h2><button type="button" aria-label="Close calling information" onClick={()=>dialog.current?.close()}><X size={21}/></button></header>
   <div className={styles.toolBody}>
    <p><strong>Calling setup required</strong></p>
    <p>এই workspace-এ official WhatsApp API দিয়ে কল করা ও রিসিভ করার সংযোগ এখনো চালু হয়নি।</p>
    <p>Meta-তে নম্বরের Calling eligibility ও activation, call webhook এবং নিরাপদ browser audio connection প্রস্তুত করতে হবে। গ্রাহককে কল দেওয়ার আগে তাঁর calling permission-ও প্রয়োজন।</p>
    <p className={styles.previewNotice}>এখান থেকে WhatsApp app বা ফোনের dialer খোলা হবে না। এখন কোনো কল শুরু হয়নি।</p>
    <button className={styles.toolPrimary} type="button" onClick={()=>dialog.current?.close()}>Back to chat</button>
   </div>
  </dialog>
 </>;
}
