'use client';

import {useEffect,useState} from 'react';

type Result={agency:string;inquiry:string;documents:{filename:string|null;receivedAt:string}[];more:boolean};

export default function InquiryDocuments({company,id}:{company:string;id:string}) {
  const [result,setResult]=useState<Result|null>(null);
  const [failed,setFailed]=useState('');
  const [opened,setOpened]=useState(false);
  const scope=company+'/'+id;
  useEffect(()=>{
    if (!opened) return;
    const controller=new AbortController();
    let loading=false;
    const load=async()=>{
      if (loading) return;
      loading=true;
      try {
        const response=await fetch('/api/marketplace/inquiry-documents?'+new URLSearchParams({company,id}),
          {cache:'no-store',signal:controller.signal});
        if (!response.ok) throw Error();
        const current:Result=await response.json();
        if (current.agency!==company || current.inquiry!==id) throw Error();
        if (!controller.signal.aborted) {setResult(current);setFailed('');}
      } catch {
        if (!controller.signal.aborted) {setResult(null);setFailed(scope);}
      } finally { loading=false; }
    };
    void load();
    const refresh=setInterval(load,30000);
    return ()=>{controller.abort();clearInterval(refresh);};
  },[company,id,scope,opened]);
  const current=result?.agency===company && result.inquiry===id ? result : null;
  return <details onToggle={e=>{
    setOpened(e.currentTarget.open);
    if (!e.currentTarget.open) {setResult(null);setFailed('');}
  }}>
    <summary>এই ইনকোয়ারির নথি</summary>
    {opened && (failed===scope?<p role="status">নথির তালিকা দেখা যাচ্ছে না।</p>:
      !current?<p role="status">নথির তালিকা লোড হচ্ছে…</p>:
      current.documents.length===0?<p>এই ইনকোয়ারিতে কোনো নথির বার্তা নেই।</p>:
      <><ul>{current.documents.map((doc,i)=><li key={i}>{doc.filename||'নামবিহীন নথি'} · <time dateTime={doc.receivedAt}>
        {new Date(doc.receivedAt).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</time></li>)}</ul>
        {current.more && <p>সর্বশেষ ৫০টি নথি দেখানো হয়েছে।</p>}</>)}
  </details>;
}
