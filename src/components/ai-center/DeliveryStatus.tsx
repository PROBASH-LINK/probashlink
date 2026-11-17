import {deliveryNeedsReview} from '@/lib/live-chat/delivery-review';
import { deliveryFailure } from '@/lib/live-chat/delivery-failure';
import { AlertCircle, Check, CheckCheck, Clock3, Loader2 } from 'lucide-react';

export function DeliveryStatus({status,errorCode,compact=false,createdAt,now}:{status:string;errorCode?:string|null;compact?:boolean;createdAt?:string|null;now?:number}){
  const failure=deliveryFailure(errorCode);
  const review=deliveryNeedsReview(status,createdAt,now);
  if(status==='failed'||review)return <span className="inline-flex items-center gap-1 font-sans font-semibold" title={review?'Send status uncertain. Check before sending again.':failure.title}>
    <AlertCircle size={13} aria-hidden="true"/>{review?'Check status':`Failed · ${failure.label}`}{!review&&failure.code?` · ${failure.code}`:''}
  </span>;
  if(compact){
    const label=status==='read'?'Read by customer':status==='delivered'?'Delivered to customer':status==='sent'?'Sent; delivery pending.':status==='sending'?'Sending…':status==='accepted'?'Accepted; delivery pending.':'Status unconfirmed.';
    return <span className="inline-flex items-center gap-1 whitespace-nowrap" title={label} aria-label={label} role="img" style={{color:status==='read'?'var(--chat-read, #0078a8)':'var(--chat-meta, #667781)'}}>
      {status==='read'||status==='delivered'?<CheckCheck size={16} aria-hidden="true"/>:status==='sent'?<Check size={16} aria-hidden="true"/>:status==='sending'?<Loader2 size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none"/>:<Clock3 size={14} aria-hidden="true"/>}
    <span aria-hidden="true">{status==='read'?'Read':status==='delivered'?'Delivered':status==='sent'?'Sent':status==='sending'?'Sending…':status==='accepted'?'Accepted':'Unconfirmed'}</span>
    </span>;
  }
  if(status==='read')return <span className="inline-flex items-center gap-1" title="Read by customer"><CheckCheck size={13} className="text-cyan-200"/>Read</span>;
  if(status==='delivered')return <span className="inline-flex items-center gap-1" title="Delivered to customer"><CheckCheck size={13}/>Delivered</span>;
  if(status==='sending')return <span className="inline-flex items-center gap-1"><Loader2 size={13} className="animate-spin motion-reduce:animate-none"/>Sending…</span>;
  if(status==='accepted')return <span className="inline-flex items-center gap-1" title="Accepted; delivery pending."><Clock3 size={13}/>Delivery pending</span>;
  if(status==='sent')return <span className="inline-flex items-center gap-1" title="Sent; delivery pending."><Check size={13}/>Sent · delivery pending</span>;
  return <span className="inline-flex items-center gap-1"><Clock3 size={13}/>Status unconfirmed</span>;
}
