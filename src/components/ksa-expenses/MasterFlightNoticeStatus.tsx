import type {KsaFlight} from '@/lib/alislah-ksa-work/client';

export type NoticeState=KsaFlight['notifications'][number]&{response?:boolean|string|null;respondedAt?:string|null};
type T=(en:string,bn:string)=>string;

export function noticeStateName(state:string,t:T){
  const labels:Record<string,[string,string]>={
    dormant:['Awaiting activation','চালু হওয়ার অপেক্ষায়'],pending:['Queued','পাঠানোর অপেক্ষায়'],
    leased:['Preparing','প্রস্তুত হচ্ছে'],sending:['Sending','পাঠানো হচ্ছে'],accepted:['Accepted by Meta','Meta গ্রহণ করেছে'],
    delivered:['Delivered','পৌঁছেছে'],read:['Read','পড়া হয়েছে'],blocked:['Contact or content needs review','যোগাযোগ বা তথ্য যাচাই প্রয়োজন'],
    unknown:['Outcome unconfirmed','ফল নিশ্চিত হয়নি'],superseded:['Replaced','পরিবর্তিত'],known_failed:['Rejected / failed','পাঠানো ব্যর্থ'],failed:['Delivery failed','পৌঁছানো ব্যর্থ'],
  };
  return labels[state]?t(...labels[state]):t('Unconfirmed','নিশ্চিত হয়নি');
}
export default function MasterFlightNoticeStatus({notices,t}:{notices:NoticeState[];t:T}){
  if(!notices?.length)return <small>{t('No notice queued for this assignment.','এই অ্যাসাইনমেন্টে বার্তা কিউতে নেই।')}</small>;
  return <ul style={{display:'grid',gap:5,paddingInlineStart:20,margin:0}}>
    {notices.map(item=>{
      const label=item.kind==='arrival'?t('Arrival receipt reminder','আগমনের রিসিভ রিমাইন্ডার'):item.role==='staff'?t('Staff ticket','স্টাফ টিকিট'):item.role==='passenger'?t('Passenger ticket','যাত্রীর টিকিট'):t('Representative ticket','প্রতিনিধির টিকিট');
      return <li key={item.role+item.kind}><strong>{label}</strong> · {noticeStateName(item.state,t)}{item.revoked&&<> · {t('Link revoked','লিংক বাতিল')}</>}
        {item.kind==='arrival'&&item.response===true&&<> · {t('Receipt confirmed','রিসিভ নিশ্চিত')}</>}</li>;
    })}
  </ul>;
}
