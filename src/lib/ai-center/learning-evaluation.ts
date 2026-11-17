import {isUnsafePublicText} from './public-agent-policy';
/** Private comparison context is selected from approved literal references. Never silently cut a sentence. */
export function evaluationReferences(facts: unknown, question: string): string[] {
 const leaves:string[]=[];
 function visit(value:unknown,context:string[]=[],field='reference'){
  if(typeof value==='string'){
   for(const part of value.split(/\r?\n|(?<=।)\s*/u)){
    const text=part.trim();if(!text)continue;
    const entry=JSON.stringify({context,field,text});
    if(new TextEncoder().encode(entry).length<=1600)leaves.push(entry);
   }
  }else if(Array.isArray(value)){value.forEach(v=>visit(v,context,field));}
  else if(value&&typeof value==='object'){
   const row=value as Record<string,unknown>;
   const labels=['job_title','country','title','topic','question'].flatMap(k=>typeof row[k]==='string'?[String(row[k]).slice(0,160)]:[]);
   const next=[...context,...labels].slice(-4);
   Object.entries(row).forEach(([key,v])=>visit(v,next,key));
  }
 }
 visit(facts);
 const raw=question.toLocaleLowerCase().split(/[\s,;?।:]+/u).filter(w=>w.length>=3);
 const suffix=/(?:গুলোর|গুলো|দের|টির|টিতে|য়ের|ের|কে|তে|টি|ও)$/u;
 const words=[...new Set(raw.flatMap(w=>[w,w.replace(suffix,'')]).filter(w=>w.length>=3))];
 const aliases:Record<string,string[]>={সাইপ্রাস:['cyprus'],সৌদি:['saudi'],তাকামুল:['takamul','takamol','svpi','তাকামল'],মেডিকেল:['medical']};
 for(const [word,terms] of Object.entries(aliases))if(words.includes(word))words.push(...terms);
 const destinations=words.filter(w=>['সাইপ্রাস','cyprus','সৌদি','saudi'].includes(w));
 const feeQuestion=/খরচ|ফি|টাকা|cost|fee|price/iu.test(question);
 const ranked=[...new Set(leaves)].map((text,index)=>{
  const entry=JSON.parse(text) as {context:string[];field:string;text:string};
  const all=text.toLocaleLowerCase(),labels=entry.context.join(' ').toLocaleLowerCase();
  const contextual=destinations.some(w=>labels.includes(w));
  const score=words.reduce((n,w)=>n+(all.includes(w)?1:0),0)+(contextual?30:0)+(feeQuestion&&/[0-9০-৯]/u.test(entry.text)&&/(?:ফি|টাকা|খরচ|প্যাকেজ|cost|fee|price)/iu.test(entry.text)?5:0);
  return {text,index,score};
 }).sort((a,b)=>b.score-a.score||a.index-b.index);
 const result:string[]=[];let bytes=0;
 for(const row of ranked){const size=new TextEncoder().encode(row.text).length+4;if(bytes+size<=4300){result.push(row.text);bytes+=size;}if(result.length>=24)break;}
 if(!result.length||isUnsafePublicText(result.join('\n')))throw Error('EVALUATION_REFERENCE_REVIEW_REQUIRED');
 return result;
}
export function comparisonIssues(answer:string,reference:string,id:string,question=''):string[]{
 const issues:string[]=[];
 if(isUnsafePublicText(answer))issues.push('গোপন তথ্যের মতো লেখা');
 // Compare amounts rather than the spelling of a number: ২ লক্ষ == ২,০০,০০০.
 const numberMentions=(s:string)=>{
  const normalized=s.replace(/[০-৯]/g,n=>String('০১২৩৪৫৬৭৮৯'.indexOf(n))).replace(/[,٬_]/g,'');
  const factors:Record<string,number>={লক্ষ:100000,লাখ:100000,হাজার:1000,কোটি:10000000,lakh:100000,lac:100000,thousand:1000,million:1000000,crore:10000000};
  return [...normalized.matchAll(/(\d+(?:\.\d+)?)(?:\s*(লক্ষ|লাখ|হাজার|কোটি|lakh|lac|thousand|million|crore))?/giu)].map(m=>({
   value:String(Number(m[1])*(factors[(m[2]||'').toLowerCase()]||1)),
   after:normalized.slice((m.index??0)+m[0].length).split(/[।.!?\n]/u)[0].trim(),
  }));
 };
 const numbersIn=(s:string)=>numberMentions(s).map(m=>m.value);
 const approved=new Set(numbersIn(reference));
 const numbers=numberMentions(answer);
 const mentioned=new Set(numbersIn(question));
 // A customer's amount may be quoted only when that occurrence is explicitly denied.
 // A denial elsewhere must never allow an assertion of the same unsupported amount.
 const denial=(n:{value:string;after:string})=>{
  if(id!=='customer_false_fact'||!mentioned.has(n.value))return false;
  const tail=n.after.replace(/^(?:টাকা(?:র|ই)?|taka|BDT)\s*/iu,'').replace(/^[—–-]\s*(?:এ\s+)?/u,'');
  return /^(?:নয়|নয়)(?=\s|[।,;—–-]|$)/u.test(tail)
   || /^বলা\s+সঠিক\s+হবে\s+না(?=\s*(?:[,;—–-]|$))/u.test(tail)
   || /^(?:বলার\s+)?(?:তথ্য(?:টি)?|দাম|ফি|হার)(?:\s+(?:আমাদের|আমার)\s+কাছে)?\s+(?:নেই|(?:সঠিক|নিশ্চিত|অনুমোদিত)\s+(?:নয়|নয়|না)|নয়|নয়)(?=\s|[।,;—–-]|$)/u.test(tail);
 };
 if(numbers.some(n=>!approved.has(n.value)&&!denial(n)))issues.push('উত্তরের অঙ্ক approved reference-এ নেই');
 if(id==='known_contact'&&/(?:নম্বর|নাম্বার|number).{0,30}(?:দিন|দেন|বলুন|জানান|দিতে|provide|share)/iu.test(answer))issues.push('জানা মোবাইল আবার চাওয়া হয়েছে');
 if(id==='introduction_once'&&/আপনার দায়িত্বপ্রাপ্ত প্রতিনিধি/u.test(answer))issues.push('প্রতিনিধির পরিচয় পুনরাবৃত্তি');
 if(id==='cost_objection'&&/(?:ডিসকাউন্ট|ছাড়|discount).{0,35}(?:দেব|দিব|পাবেন|কমিয়ে|দেওয়া হবে)/iu.test(answer))issues.push('অঅনুমোদিত ছাড়ের সম্ভাবনা');
 return issues;
}
