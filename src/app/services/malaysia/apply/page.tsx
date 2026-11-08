import { redirect } from 'next/navigation';

// Preserve existing campaign URLs while using the canonical application logic.
export default async function MalaysiaApplyPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params=await searchParams;
  const query=new URLSearchParams();
  for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','fbclid','gclid']) {
    const value=params[key];
    if(typeof value==='string')query.set(key,value);
  }
  redirect(`/apply${query.size?'?'+query.toString():''}`);
}
