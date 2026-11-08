'use client';
import toast from 'react-hot-toast';
import {centralCompany} from './contracts';
import {centralWorkspacePath} from './legacy-control';

/** Check before an old form uploads a file, updates a stage or sends a notification. */
export async function allowLegacyCentralAction(company:unknown,action:'workflow'|'passport_entry',passportNo?:string,operations=false):Promise<boolean>{
 try{
  if(!centralCompany(company))throw Error();
  const response=await fetch('/api/central-services/control',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({company,action,...(operations?{operations:true}:{}),...(action==='passport_entry'?{passportNo:passportNo?.trim().toUpperCase()}:{} )}),signal:AbortSignal.timeout(15000)});
  const result=await response.json();
  if(!response.ok||result.company!==company||typeof result.enforced!=='boolean'||typeof result.entryReady!=='boolean')throw Error();
  if(!result.enforced||action==='passport_entry'&&result.entryReady)return true;
  toast(t=><span>এই ধাপ কেন্দ্রীয় সার্ভিস থেকে পরিচালিত হবে। <a className="font-bold underline" href={centralWorkspacePath(company)} onClick={()=>toast.dismiss(t.id)}>সার্ভিস খুলুন</a></span>,{duration:8000});
 }catch{toast.error('কেন্দ্রীয় অনুমোদনের অবস্থা যাচাই হয়নি। একটু পরে আবার চেষ্টা করুন।');}
 return false;
}
