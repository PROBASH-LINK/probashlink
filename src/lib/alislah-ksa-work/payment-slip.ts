'use client';
import {supabase} from '@/lib/supabase';

type ProofKind = 'payment' | 'iqama' | 'kafala';
function endpoint(kind:ProofKind){return '/api/master/alislah-ksa-work/'+(kind==='payment'?'payment-slip':kind+'-proof');}
export const evidenceHref = (kind:ProofKind,path:string) => endpoint(kind)+'?path='+encodeURIComponent(path);
export const paymentSlipHref = (path:string) => evidenceHref('payment',path);
export const payWithSlip = (requestId:string,file:File,payment:Record<string,unknown>) => saveWithDocument('payment',requestId,file,payment);


export async function saveWithDocument(kind:ProofKind, requestId: string, file: File, input:Record<string, unknown>): Promise<void> {
  if (!file.name.trim() || file.name.length>200 || /[\x00-\x1f\x7f/\\]/.test(file.name)) throw new Error('Choose a shorter file name. · ছোট একটি ফাইল নাম দিন।');
  if (!['image/png','image/jpeg','application/pdf'].includes(file.type) || !file.size || file.size > 10*1024*1024) {
    throw new Error('Choose a PNG, JPG or PDF up to 10 MB. · সর্বোচ্চ ১০ এমবি PNG, JPG বা PDF দিন।');
  }
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const hash = Array.from(new Uint8Array(digest),uint=>uint.toString(16).padStart(2,'0')).join('');
  async function step(stage: 'prepare'|'verify') {
    const res = await fetch(endpoint(kind), {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({requestId,mime:file.type,size:file.size,hash,stage,...(stage==='verify'?{[kind==='payment'?'payment':'input']:input,slipName:file.name}:{})})});
    const data = await res.json();
    if (!res.ok || (stage==='prepare' ? typeof data.uploadPath!=='string' : data.ok!==true)) {
      if (data.error==='PAYMENT_CHANGED') throw new Error('The record changed. Refresh to review. · তথ্য পরিবর্তিত হয়েছে। রিফ্রেশ করে দেখুন।');
      throw new Error('Could not confirm the record. Retry with the same file and details. · রেকর্ড নিশ্চিত হয়নি। একই তথ্য ও ফাইল দিয়ে আবার চেষ্টা করুন।');
    }
    return data as {uploadPath:string;token?:string|null};
  }
  const {uploadPath,token} = await step('prepare');
  if (token) {
    const {error} = await supabase.storage.from(kind==='payment'?'alislah-ksa-payment-slips':'alislah-ksa-passenger-evidence').uploadToSignedUrl(uploadPath,token,file,{contentType:file.type,upsert:false});
    if (error && !/duplicate|already exists/i.test(error.message)) throw new Error('Slip upload incomplete. Please retry. · স্লিপ আপলোড হয়নি। আবার চেষ্টা করুন।');
  }
  await step('verify');
}
