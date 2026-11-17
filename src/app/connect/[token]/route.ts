import {passportReaderService} from '@/lib/passport-reader/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
function html(text:string,status:number,phone?:string,chatId?:string,redirect=false){
 const url=phone?`https://wa.me/${phone}?text=${encodeURIComponent(`আসসালামু আলাইকুম, AL ISLAH-এর চ্যাট থেকে যোগাযোগ করছি। ${chatId||''}`)}`:null;
 return new Response(`<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AL ISLAH · WhatsApp যোগাযোগ</title><style>body{margin:0;background:#f0f6f3;font:18px system-ui,sans-serif;color:#183b30;display:grid;place-items:center;min-height:100vh}main{max-width:420px;padding:32px;margin:20px;background:white;border-radius:20px;text-align:center}h1{font-size:25px}a{display:block;background:#087b4c;color:#fff;border-radius:12px;padding:16px;text-decoration:none;margin-top:24px}small{display:block;color:#536960;margin-top:18px}</style><main><strong>AL ISLAH INTERNATIONAL</strong><h1>${text}</h1>${url?`<p>ব্যক্তিগত WhatsApp: +${phone}</p><a href="${url}" rel="noreferrer">WhatsApp-এ মেসেজ দিন</a><small>নিজে থেকে না খুললে উপরের বাটন চাপুন। WhatsApp খুললে মেসেজটি দেখে Send চাপুন।</small>`:'<p>মূল AL ISLAH চ্যাটে ফিরে সহায়তা নিন।</p>'}</main></html>`,{status:redirect&&url?302:status,headers:{...(redirect&&url?{Location:url}:{}),'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
}
export async function GET(_request:Request,{params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 if(token==='demo')return html('নমুনা প্রিভিউ · এটি আসল যোগাযোগের নম্বর নয়',200,'15555550123','ID #DEMO');
 if(!/^[a-f0-9]{64}$/.test(token))return html('লিংকটি সঠিক নয় অথবা মেয়াদ শেষ',404);
 try{const {data,error}=await passportReaderService().rpc('app_alislah_handoff_link',{p_token:token});if(error||!data||!['customer','staff'].includes(data.audience)||!/^[1-9][0-9]{7,14}$/.test(data.phone)||!/^ID #[0-9]+$/.test(data.chatId))return html('লিংকটি সঠিক নয় অথবা মেয়াদ শেষ',404);return html(data.audience==='customer'?'আপনার প্রতিনিধির WhatsApp-এ নিয়ে যাওয়া হচ্ছে…':'আপনার কাস্টমারের WhatsApp-এ নিয়ে যাওয়া হচ্ছে…',200,data.phone,data.chatId,true);}catch{return html('এই মুহূর্তে যোগাযোগের তথ্য পাওয়া যাচ্ছে না',503);}
}
