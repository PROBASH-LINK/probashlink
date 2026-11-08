import {projectPublicKnowledge} from '@/lib/ai-center/public-agent-policy';
type Entry={approval_status?:unknown;audience?:unknown;title?:unknown;content?:unknown;approved_at?:unknown};
/** Public composition receives only approved customer entries from this company. */
export function thawabetPublicKnowledge(entries:Entry[],sharedBusinessKnowledge?:unknown,company='thawabet'){
 if(!Array.isArray(entries)||entries.length>200)throw Error('AI_COLLECTION_LIMIT');
 const approved=entries.filter(r=>r.approval_status==='approved'&&r.audience==='customer');
 const data:{jobs:unknown[];faqs:unknown[];company:unknown[]}={jobs:[],faqs:[],company:[]};
 for(const row of approved){
  const content=row.content;
  if(content&&typeof content==='object'&&!Array.isArray(content)&&['jobs','faqs','company'].some(k=>Array.isArray((content as Record<string,unknown>)[k]))){
   for(const key of ['jobs','faqs','company'] as const){const value=(content as Record<string,unknown>)[key];if(Array.isArray(value))data[key].push(...value);}
  }else data.company.push({topic:row.title,details:typeof content==='string'?content:JSON.stringify(content)});
 }
 return {approved:approved.length>0,approvedAt:typeof approved[0]?.approved_at==='string'?approved[0].approved_at:null,data:projectPublicKnowledge({...data,...(sharedBusinessKnowledge!==undefined?{shared_business_knowledge:sharedBusinessKnowledge}:{})},company)};
}
