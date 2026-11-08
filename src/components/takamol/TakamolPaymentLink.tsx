'use client';
import{useEffect,useRef,useState}from'react';
import{ArrowLeft,ArrowRight,BookOpen,Check,Clock3,FileText,Loader2,ScanLine,Upload,HeartPulse,Phone,LockKeyhole,RefreshCw,AlertCircle,X}from'lucide-react';
import{useTheme}from'../theme/ThemeProvider';
import s from'./TakamolApprovedPayment.module.css';
import PaymentPassengerPhoto from '../medical-payments/PaymentPassengerPhoto';
type Payment={jobId:string;name:string;passportNo:string;stage:string;amountMinor:number;phone?:string};
const proofTypes=['image/jpeg','image/png','image/webp'];
export default function TakamolPaymentLink({token}:{token:string}){return <TakamolPaymentContent key={token} token={token}/>;}
function TakamolPaymentContent({token}:{token:string}){
 const{theme}=useTheme();const[photo,setPhoto]=useState<string|null>(null);const[language,setLanguage]=useState<'bn'|'en'>('bn'),[record,setPayment]=useState<Payment|null>(null),[error,setError]=useState(''),[file,setFile]=useState<File|null>(null),[sending,setBusy]=useState(false),[saved,setSaved]=useState(false),[amount,setAmount]=useState(''),[reference,setReference]=useState(''),[qrLoaded,setQrLoaded]=useState(false),[qrFailed,setQrFailed]=useState(false);const requestId=useRef(''),writing=useRef(false);const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const amountMatches=/^25000(?:\.0{1,2})?$/.test(amount.replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/,/g,'').trim());
 useEffect(()=>{
  const c=new AbortController();let objectUrl:string|undefined;
  void(async()=>{
   try{
    const r=await fetch('/api/takamol/payment-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store',signal:c.signal}),v=await r.json();
    if(!r.ok||v.amountMinor!==2500000||typeof v.name!=='string'||typeof v.passportNo!=='string'||typeof v.stage!=='string')throw Error();
    if(c.signal.aborted)return;setPayment(v);
   }catch{if(!c.signal.aborted)setError('পেমেন্ট লিংকটি পাওয়া যাচ্ছে না বা মেয়াদ শেষ হয়েছে। দায়িত্বপ্রাপ্ত স্টাফের সঙ্গে যোগাযোগ করুন।');return;}
   // An unavailable portrait must not prevent the existing payment workflow.
   try{
    const r=await fetch('/api/takamol/payment-link/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store',signal:c.signal});
    if(!r.ok||!['image/jpeg','image/png','image/webp'].includes(r.headers.get('content-type')||''))return;
    const blob=await r.blob();if(c.signal.aborted||blob.size<1||blob.size>5*1024*1024)return;
    objectUrl=URL.createObjectURL(blob);setPhoto(objectUrl);
   }catch{/* Only the portrait is unavailable; retain the verified payment. */}
  })();return()=>{c.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[token]);
 async function submit(){if(!file||file.size>4194304||!proofTypes.includes(file.type)||writing.current||!amountMatches||!reference.trim()||!qrLoaded||qrFailed)return;writing.current=true;setBusy(true);setError('');try{if(!requestId.current)requestId.current=crypto.randomUUID();const form=new FormData();form.set('token',token);form.set('requestId',requestId.current);form.set('file',file);form.set('amount','25000.00');form.set('reference',reference.trim());const r=await fetch('/api/takamol/payment-link/proof',{method:'POST',body:form,cache:'no-store'}),v=await r.json();if(!r.ok||v.jobId!==record?.jobId||v.submitted!==true)throw Error();setSaved(true);setFile(null);}catch{setError('জমা নিশ্চিত হয়নি। পেজ রিফ্রেশ করে অবস্থা দেখুন। আবার টাকা পাঠাবেন না।');}finally{writing.current=false;setBusy(false);}}

 const payment=record?{candidateName:record.name,passportNo:record.passportNo,phone:record.phone||'—',state:saved||record.stage==='verification_pending'?'pending':record.stage==='payment_pending'?'awaiting_proof':'completed'}:null;
 const busy=!record&&!error?'load':sending?'submit':null,configured=true,qrUrl='/payment-assets/alislah-bangla-qr.png',money=language==='bn'?'২৫,০০০':'25,000',proofLimit=language==='bn'?'৪':'4',confirmedAmount=amount,proof=file,amountMismatch=!!amount.trim()&&!amountMatches;
 const proofRequestId=requestId,fileInput=useRef<HTMLInputElement>(null),MEDICAL_PROOF_MIMES=proofTypes;
 const ready=!!payment&&payment.state==='awaiting_proof'&&amountMatches&&reference.trim()&&proof&&qrLoaded&&!qrFailed&&!busy;
 const configuration={qrDocumentUrl:null};
 const setConfirmedAmount=setAmount,chooseProof=(input:HTMLInputElement)=>{const f=input.files?.[0]??null;requestId.current='';if(f&&(f.size<1||f.size>4194304||!proofTypes.includes(f.type))){setFile(null);setError(t('৪ এমবির মধ্যে JPG, PNG বা WebP দিন।','Choose JPG, PNG or WebP up to 4 MB.'));return;}setError('');setFile(f);};
 const submitProof=()=>void submit(),errorMessage=error,refresh=()=>window.location.reload();

 return <div className={s.overlay} data-theme={theme}><div className={s.dialog} data-step="payment" data-company="alislah" data-role="Admin" lang={language}><header className={s.header}><span className={s.headerIcon}><BookOpen size={19}/></span><div><h2>{t('তাকামুল পেমেন্ট','Takamol Payment')}</h2><small>{t('আল ইসলাহ ইন্টারন্যাশনাল','AL ISLAH INTERNATIONAL')}</small></div><div className={s.headerActions}><button type="button" className={s.languageButton} onClick={()=>setLanguage(language==='bn'?'en':'bn')}>{language==='bn'?'EN':'বাংলা'}</button><a className={s.closeButton} href="/management/dashboard/passports/workflow" aria-label={t('বন্ধ করুন','Close')}><X size={19}/></a></div></header><div className={s.body}><section className={s.payment} aria-label={t('তাকামুল পেমেন্ট', 'Takamol payment')} aria-busy={!!busy}>
    {!payment && busy === 'load' && <div className={s.paymentState} role="status"><Loader2 className={s.spinner} size={24}/><p>{t('সংরক্ষিত পেমেন্টের তথ্য আনা হচ্ছে…', 'Loading saved payment details…')}</p></div>}
    {payment && <>
      <div className={s.paymentSummary}>
        <div className={s.paymentBill}><span><HeartPulse size={20}/>{t('তাকামুল ফি', 'Takamol Fee')}</span><strong>৳ {money}</strong></div>
        <div className={s.paymentPerson}>
          <div className={s.paymentPersonHead}><PaymentPassengerPhoto src={photo} className={s.paymentPhoto} language={language}/><div><small>{t('যাত্রীর তথ্য', 'Passenger details')}</small><strong>{payment.candidateName}</strong></div></div>
          <div className={s.paymentMeta}><div><BookOpen size={17}/><div><span>{t('পাসপোর্ট নম্বর', 'Passport number')}</span><strong>{payment.passportNo}</strong></div></div><div><Phone size={17}/><div><span>{t('যাত্রী / এজেন্টের ফোন', 'Passenger / Agent phone')}</span><strong>{payment.phone || '—'}</strong></div></div></div>
        </div>
      </div>
      {payment.state === 'awaiting_proof' ? <div className={s.qrCheckout}>
        <div className={s.qrInstructions}><ScanLine size={20}/><div><strong>{t('উপরে দেখানো অঙ্কটিই পরিশোধ করুন', 'Pay the exact amount shown above')}</strong><p>{t('বিকাশ বা বাংলা QR সমর্থিত ব্যাংক অ্যাপ থেকে QR কোড স্ক্যান করে পেমেন্ট করুন।', 'Scan the QR code using bKash or a Bangla QR supported bank app to pay.')}</p></div></div>
        <div className={s.qrVisual}>{configured && !qrFailed ? <div className={s.qrFrame}><img src={qrUrl} alt={t('পেমেন্টের বাংলা কিউআর কোড', 'Bangla QR payment code')} onLoad={() => setQrLoaded(true)} onError={() => {setQrFailed(true); setQrLoaded(false);}}/></div> : <div className={s.qrUnavailable}><LockKeyhole size={23}/><span>{t('পেমেন্ট কিউআর প্রস্তুত নয়', 'Payment QR unavailable')}</span></div>}{configured && configuration?.qrDocumentUrl === '/payment-assets/alislah-bangla-qr.pdf' && <a className={s.qrPdfLink} href="/payment-assets/bank-details.html" target="_blank" rel="noopener noreferrer"><FileText size={12}/>{t('বাংলা QR কোড দেখুন', 'View Bangla QR Code')}</a>}</div>
        <div className={s.qrFields}>
          <div className={s.qrEntryRow}><label className={s.field} data-invalid={amountMismatch || undefined}><span>{t('পরিশোধের অঙ্ক', 'Amount to Pay')}<b className={s.required} aria-hidden="true">*</b></span><input name="payment_amount" type="text" inputMode="decimal" value={confirmedAmount} required disabled={!!busy || !configured || qrFailed} placeholder="0.00" autoComplete="off" aria-invalid={amountMismatch || undefined} aria-describedby="medical-payment-message" onChange={event => {setConfirmedAmount(event.target.value); proofRequestId.current = ''; setError('');}}/></label><label className={s.field}><span>{t('ট্রানজেকশন আইডি / রেফারেন্স', 'Transaction ID / Reference')}<b className={s.required} aria-hidden="true">*</b></span><input name="payment_reference" value={reference} required disabled={!!busy || !configured || qrFailed} maxLength={100} autoComplete="off" spellCheck={false} aria-describedby="medical-payment-message" onChange={event => {setReference(event.target.value); proofRequestId.current = ''; setError('');}}/></label></div>
          <label className={s.proofUpload} aria-disabled={!!busy || !configured || qrFailed}><strong><Upload size={15}/>{t('পেমেন্টের স্ক্রিনশট', 'Payment screenshot')}<b className={s.required} aria-hidden="true">*</b></strong><span>{proof?.name || t(`JPG, PNG বা WebP · সর্বোচ্চ ${proofLimit} এমবি`, `JPG, PNG or WebP · Up to ${proofLimit} MB`)}</span><input ref={fileInput} name="payment_proof" type="file" required disabled={!!busy || !configured || qrFailed} accept={MEDICAL_PROOF_MIMES.join(',')} aria-label={t('পেমেন্টের স্ক্রিনশট', 'Payment screenshot')} aria-describedby="medical-payment-message" onChange={event => chooseProof(event.currentTarget)}/></label>
          <button type="button" className={`${s.button} ${s.primary} ${s.qrSubmit}`} disabled={!ready} onClick={submitProof}>{busy === 'submit' ? <Loader2 className={s.spinner} size={15}/> : <ArrowRight size={15}/>} {busy === 'submit' ? t('জমা হচ্ছে…', 'Submitting…') : t('এখন পেমেন্ট করুন', 'Pay Now')}</button>
          <p className={s.paymentNotice} id="medical-payment-message" data-error={amountMismatch || qrFailed || !configured || undefined}>{amountMismatch ? t('অঙ্কটি উপরের তাকামুল ফি-এর সঙ্গে মিলতে হবে।', 'The amount must match the medical fee above.') : qrFailed || !configured ? t('কিউআর লোড হয়নি। পেমেন্ট পাঠাবেন না; আবার চেষ্টা করুন।', 'The QR did not load. Do not pay; retry.') : t('অঙ্ক মিলিয়ে রেফারেন্স ও স্ক্রিনশট দিন।', 'Match the amount and provide a reference and screenshot.')}</p>
        </div>
      </div> : <div className={s.paymentState} role="status"><span className={s.paymentStateIcon}>{payment.state==='completed'?<Check size={23}/>:<Clock3 size={23}/>}</span><h3>{payment.state==='completed'?t('পেমেন্ট সম্পূর্ণ','Payment completed'):t('মাস্টারের যাচাইয়ের অপেক্ষায়','Awaiting Master confirmation')}</h3><p>{t('পেমেন্টের তথ্য সংরক্ষিত আছে। আবার টাকা পাঠাবেন না।','Payment details are saved. Do not pay again.')}</p></div>}
    </>}
    {error && <p className={s.error} role="alert"><AlertCircle size={15}/>{errorMessage}</p>}
    {(!payment || qrFailed || !configured || error) && busy !== 'load' && <div className={s.paymentActions}><button type="button" className={s.button} disabled={!!busy} onClick={() => {if (qrFailed) {setQrFailed(false); setQrLoaded(false);} refresh();}}><RefreshCw size={14}/>{payment && error ? t('অবস্থা হালনাগাদ', 'Refresh status') : t('আবার চেষ্টা করুন', 'Retry')}</button></div>}
  </section></div><footer className={s.footer}><a className={s.button} href="/management/dashboard/passports/workflow"><ArrowLeft size={14}/>{t('পেছনে','Back')}</a><span className={s.paymentNotice}>{t('তাকামুল পেমেন্ট','Takamol Payment')}</span></footer></div></div>;
}
