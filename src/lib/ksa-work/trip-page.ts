import 'server-only';
import {AccessError} from '@/lib/security/access';
import {tripHeaders,tripKinds,tripFailure,type TripContext,type DocKind} from './trip-access';

export type TripLanguage = 'en' | 'bn';
const words = {
  en:{trip:'My trip',staff:'Passenger files and balance',pickup:'Pickup card',name:'Passenger',passport:'Passport number',departure:'Departure · Bangladesh time',arrival:'Arrival · Saudi time',rep:'Saudi representative',contact:'Show contact',due:'Passenger balance due',ownDue:'Your balance due',unknown:'Not verified',missing:'Unavailable',documents:'Documents',before:'Before you fly',early:'Arrive at the airport 3–5 hours before departure.',carry:'Bring your passport, ticket and manpower EC copy.',handover:'Reconcile the balance and hand the passport and required documents to the passenger.',received:'Passenger pickup confirmed.',pending:'After pickup, use your WhatsApp arrival reminder to confirm receipt or submit a photo.',sample:'Fictional sample',currency:'BDT'},
  bn:{trip:'আমার যাত্রা',staff:'যাত্রীর ফাইল ও বকেয়া',pickup:'বিমানবন্দরে রিসিভ',name:'যাত্রী',passport:'পাসপোর্ট নম্বর',departure:'ছাড়বে · বাংলাদেশ সময়',arrival:'পৌঁছাবে · সৌদি সময়',rep:'সৌদি প্রতিনিধি',contact:'যোগাযোগ দেখুন',due:'যাত্রীর বকেয়া',ownDue:'আপনার বকেয়া',unknown:'যাচাই করা যায়নি',missing:'পাওয়া যায়নি',documents:'নথি',before:'যাত্রার আগে',early:'ফ্লাইট ছাড়ার ৩–৫ ঘণ্টা আগে বিমানবন্দরে পৌঁছান।',carry:'পাসপোর্ট, টিকিট ও ম্যানপাওয়ারের ইসি কপি সঙ্গে রাখুন।',handover:'বকেয়ার হিসাব মিলিয়ে পাসপোর্ট ও প্রয়োজনীয় নথি যাত্রীকে বুঝিয়ে দিন।',received:'যাত্রী রিসিভ নিশ্চিত হয়েছে।',pending:'রিসিভের পরে WhatsApp-এর রিসিভের বার্তায় ‘রিসিভ করেছি’ চাপুন। ‘ছবি দিন’ থাকলে ছবি জমা দিয়েও নিশ্চিত করতে পারবেন।',sample:'কাল্পনিক নমুনা',currency:'টাকা'}
};
const labels:Record<TripLanguage,Record<DocKind,string>>={
  en:{ticket:'Flight ticket',passport:'Passport copy',photo:'Passenger photo',visa:'Visa copy',ec:'Manpower EC copy'},
  bn:{ticket:'ফ্লাইট টিকিট',passport:'পাসপোর্ট কপি',photo:'যাত্রীর ছবি',visa:'ভিসা কপি',ec:'ম্যানপাওয়ার ইসি কপি'}
};
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const style='*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#eef2f8;color:#172b44;font:16px/1.55 system-ui,sans-serif}main{width:min(100% - 28px,540px);margin:36px auto;padding:25px;border:1px solid #d6dfe9;background:#fff;border-radius:16px}small{color:#475976}h1{font-size:26px;margin:.35em 0 .7em}h2{font-size:17px;margin-top:22px}dl{display:grid;grid-template-columns:minmax(90px,1fr) 2fr;gap:10px;margin:14px 0}dt{color:#536080}dd{margin:0;overflow-wrap:anywhere}ul{padding:0;list-style:none}li{padding:10px 0;border-bottom:1px solid #e6ebf3}a{color:#234482;font-weight:650}button{background:#245c48;color:white;border:0;border-radius:8px;padding:12px 16px;font:inherit;font-weight:650}strong{overflow-wrap:anywhere}span{color:#596b79}';
const formStyle = `
body{background:radial-gradient(ellipse at 75% 12%,#edf0fb,transparent 60%),#f3f5fa;color:#1c2f4a}main{max-width:600px;width:calc(100% - 24px);margin:clamp(14px,5vh,48px) auto;border-radius:18px;padding:clamp(17px,4vw,28px);box-shadow:0 14px 42px #25345712,0 3px 7px #2833500b;overflow:hidden}
.trip-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:calc(-1 * clamp(17px,4vw,28px)) calc(-1 * clamp(17px,4vw,28px)) 17px;padding:19px clamp(17px,4vw,28px);background:linear-gradient(110deg,#ede7fb,#e8f2fb);border-bottom:1px solid #dce2ef}.trip-head h1{font-size:clamp(23px,4.5vw,30px);margin:3px 0;line-height:1.2}.switch{color:#354b77;display:inline-block;padding:8px 11px;border:1px solid #ccd6e6;border-radius:8px;background:#fff;font-size:13px;text-decoration:none;white-space:nowrap}
.identity{margin:12px 0}.identity strong{display:block;font-size:20px;line-height:1.45}.identity small{display:block}.legs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}.leg{min-width:0;overflow-wrap:anywhere;border:1px solid #dce3ed;background:#f7f9fc;border-radius:10px;padding:10px 13px}.leg small,.leg b,.leg time{display:block}.leg time{color:#495870;font-size:.87em}.row,.balance{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:10px 0}.balance{padding:12px 13px;border-radius:10px;background:#fcf5e7;color:#634512}.balance b{font-size:18px}.files{padding:0;margin:9px 0;list-style:none}.files li{padding:0;border:none;margin:6px 0}.doc{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid #dce2ed;border-radius:9px;font-size:15px;text-decoration:none}.doc[aria-disabled]{color:#586474;background:#f6f7fa}.trip-instructions{color:#912633;margin:18px 0 0}.trip-instructions h2{color:inherit;font-weight:750;margin:0 0 4px}.trip-instructions p{margin:4px 0}.tip{margin-top:16px;font-size:14px}summary{cursor:pointer;color:#334f80;font-weight:600}a:focus-visible,summary:focus-visible{outline:3px solid #7662ab;outline-offset:3px}
`;
function html(body:string,status=200,lang:TripLanguage='bn') {
  return new Response('<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>AL ISLAH · Trip details</title><style>'+style+formStyle+'</style></head><body><main>'+body+'</main></body></html>',{
    status,headers:{...tripHeaders,'Content-Language':lang,'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
export function unavailableTrip(error:unknown) {
  const status=error instanceof AccessError?error.status:503;
  if (status===401) return html('<h1>পরিচয় যাচাই প্রয়োজন</h1><p>আপনার যাচাইকৃত অ্যাকাউন্টে প্রবেশ করে এই লিংকটি আবার খুলুন।</p><a href="/login" rel="noreferrer">Sign in</a>',401);
  if (status===409) return html('<h1>রিসিভ নিশ্চিত হয়নি</h1><p>বর্তমান লিংকটি আবার খুলে সর্বশেষ অবস্থা দেখুন।</p>',409);
  return html('<h1>তথ্য পাওয়া যাচ্ছে না</h1><p>বর্তমান সফরের জন্য দেওয়া লিংকটি ব্যবহার করুন।</p>',status);
}
export function sampleTripPage() {
  return html('<h1>Sample pickup card</h1><p>নমুনা সফর · Demo itinerary</p><dl><dt>Departure</dt><dd>Origin airport · Bangladesh time</dd><dt>Arrival</dt><dd>Destination airport · Saudi time</dd></dl><p>এটি একটি কাল্পনিক নমুনা। কোনো বাস্তব টিকিট বা নথি এখানে নেই।</p>');
}
export function renderTrip(ctx:TripContext,token:string,options:{language?:TripLanguage;sample?:boolean}={}) {
  if (ctx.accessScope==='ticket') throw tripFailure();
  const lang=options.language==='bn'?'bn':'en', t=words[lang], sample=options.sample===true;
  const path=sample?'/trip/alislah/sample/passenger':'/trip/alislah/'+encodeURIComponent(token);
  const full=ctx.accessScope==='trip';
  const financial=full && ctx.role!=='saudi_rep';
  const title=ctx.role==='saudi_rep'?t.pickup:ctx.role==='staff'?t.staff:t.trip;
  const other=lang==='bn'?'en':'bn', switchLabel=other==='bn'?'বাংলা':'English';
  const head='<header class="trip-head"><div><small>ProbashLink · AL ISLAH'+(sample?' · '+t.sample:'')+'</small><h1>'+title+'</h1></div><a class="switch" rel="noreferrer" lang="'+other+'" href="'+path+'?lang='+other+'">'+switchLabel+'</a></header>';
  const identity='<section class="identity"><small>'+t.name+'</small><strong>'+escape(ctx.passengerName||t.missing)+'</strong>'+(full?'<small>'+t.passport+' · <bdi>'+escape(ctx.passportNumber||t.missing)+'</bdi></small>':'')+'</section>';
  function leg(label:string,airport:string|null,at:string|null,zone:string) {
    const formatted=at && Number.isFinite(Date.parse(at))?new Intl.DateTimeFormat(lang==='bn'?'bn-BD':'en-GB',{timeZone:zone,year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(at)):t.missing;
    return '<div class="leg"><small>'+label+'</small><b>'+escape(airport||t.missing)+'</b><time>'+escape(formatted)+'</time></div>';
  }
  const itinerary='<div class="legs">'+leg(t.departure,ctx.departureAirport,ctx.flightAt,'Asia/Dhaka')+leg(t.arrival,ctx.arrivalAirport,ctx.arrivalAt,'Asia/Riyadh')+'</div>';
  const rep='<div class="row"><span>'+t.rep+'</span><strong>'+escape(ctx.representative||t.missing)+'</strong></div>'+
    (financial && ctx.representativePhone ? '<details><summary>'+t.contact+'</summary><div class="row"><span>WhatsApp</span><bdi>'+escape(ctx.representativePhone)+'</bdi></div></details>':'');
  const number=ctx.due===null?null:new Intl.NumberFormat(lang==='bn'?'bn-BD':'en-GB',{maximumFractionDigits:2}).format(ctx.due);
  const money=number===null?t.unknown:lang==='bn'?number+' '+t.currency:t.currency+' '+number;
  const due=financial?'<div class="balance"><span>'+(ctx.role==='passenger'?t.ownDue:t.due)+'</span><b>'+money+'</b></div>':'';
  const docs=tripKinds(ctx.role,ctx.accessScope).map(kind=>{
    const label=labels[lang][kind], matched=ctx.documents.filter(d=>d.kind===kind);
    const cap=kind==='ticket'?ctx.ticketFileToken:null;
    const eligible=matched.length===1 && (sample || kind!=='ticket' || !full || ctx.role!=='passenger' || Boolean(cap));
    const url=sample?'/trip-samples/alislah/'+kind+'.pdf':'/trip/alislah/'+encodeURIComponent(cap||token)+'/file/'+kind;
    return '<li>'+(eligible?'<a class="doc" rel="noreferrer" href="'+url+'">'+label+'<span aria-hidden="true">↗</span></a>':
      '<span class="doc" aria-disabled="true">'+label+'<small>'+t.missing+'</small></span>')+'</li>';
  }).join('');
  const footer=ctx.role==='saudi_rep'?'<p class="tip">'+(ctx.received?t.received:t.pending)+'</p>':
    !full?'':ctx.role==='passenger'?'<section class="trip-instructions"><h2>'+t.before+'</h2><p>'+t.early+'</p><p>'+t.carry+'</p></section>':
    '<p class="trip-instructions">'+t.handover+'</p>';
  return html(head+identity+itinerary+rep+due+'<h2>'+t.documents+'</h2><ul class="files">'+docs+'</ul>'+footer,200,lang);
}
