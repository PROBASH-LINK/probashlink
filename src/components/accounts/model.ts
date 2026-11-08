import {legacyDocumentUrl} from '@/lib/documents/legacy-client';
export type AccountReceiptStatus='pending'|'approved'|'rejected'|'unknown';
export type AccountReceipt={
 id:string;voucher:string;passportId:string|null;customer:string;passportNo:string;
 date:string;amount:number;method:string;status:AccountReceiptStatus;attachmentUrl:string|null;
};
export const statusLabels={
 pending:{bn:'যাচাই বাকি',en:'Pending review'},
 approved:{bn:'অনুমোদিত',en:'Approved'},
 rejected:{bn:'প্রত্যাখ্যাত',en:'Rejected'},
 unknown:{bn:'অবস্থা অজানা',en:'Unknown status'},
} as const;
/** All figures describe only the currently loaded page, never a company ledger. */
export function receiptPageSummary(rows:AccountReceipt[]){
 return {pending:rows.filter(r=>r.status==='pending').length,approved:rows.filter(r=>r.status==='approved').length,rejected:rows.filter(r=>r.status==='rejected').length,approvedAmount:rows.filter(r=>r.status==='approved').reduce((sum,r)=>sum+r.amount,0)};
}
export function safeReceiptAttachment(value:string|null){
 if(!value)return null;
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?legacyDocumentUrl(url.href):null;}catch{return null;}
}

/** A record summary, not an inferred approval or submission history. */
export function receiptTimeline(receipt:AccountReceipt){
 const events:Array<{id:string;label:{bn:string;en:string};note:{bn:string;en:string};date:string|null;complete:boolean}>=[];
 if(receipt.date)events.push({id:'date',label:{bn:'রসিদের তারিখ',en:'Receipt date'},note:{bn:'বর্তমান রসিদে সংরক্ষিত তারিখ',en:'Date stored on the current receipt'},date:receipt.date,complete:true});
 events.push({id:'status',label:statusLabels[receipt.status],note:receipt.status==='pending'?{bn:'অনুমোদিত যাচাইকারীর সিদ্ধান্তের অপেক্ষায়',en:'Awaiting an authorized reviewer’s decision'}:receipt.status==='approved'?{bn:'বর্তমান রেকর্ডে অনুমোদিত; অনুমোদনের সময় দেওয়া নেই',en:'Approved in the current record; approval time is unavailable'}:receipt.status==='rejected'?{bn:'বর্তমান রেকর্ডে প্রত্যাখ্যাত; মূল তালিকায় পরের কাজ দেখুন',en:'Rejected in the current record; check the original list for next actions'}:{bn:'রেকর্ড থেকে অবস্থা নিশ্চিত করা যায়নি',en:'The record does not confirm a status'},date:null,complete:receipt.status==='approved'});
 return events;
}

/** Date display only: calendar-only records keep their day; timestamps use Dhaka. */
export function formatReceiptDate(value:string|null,language:'bn'|'en'){
 if(!value)return '—';
 const dayOnly=/^\d{4}-\d{2}-\d{2}$/.test(value);
 const date=new Date(dayOnly?`${value}T00:00:00Z`:value);
 if(!Number.isFinite(date.getTime())||dayOnly&&date.toISOString().slice(0,10)!==value)return '—';
 return new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Dhaka'}).format(date);
}

export type ReceiptViewOrder='record'|'newest'|'amount';
export type ReceiptViewStatus='all'|AccountReceiptStatus;
/** Filter and sort the loaded page only; never mutate API records or imply full-ledger totals. */
export function receiptView(rows:AccountReceipt[],status:ReceiptViewStatus,order:ReceiptViewOrder,withSlip=false){
 const visible=rows.filter(row=>(status==='all'||row.status===status)&&(!withSlip||safeReceiptAttachment(row.attachmentUrl)!==null));
 if(order==='record')return visible;
 return visible.map((row,index)=>({row,index})).sort((a,b)=>{
  const difference=order==='amount'?b.row.amount-a.row.amount:(Date.parse(b.row.date)||0)-(Date.parse(a.row.date)||0);
  return difference||a.index-b.index;
 }).map(({row})=>row);
}
