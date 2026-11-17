export const profileFields = ['business','audience','goals','style','rules'] as const;
export type MarketingProfile = Record<typeof profileFields[number],string>;
export const emptyProfile:MarketingProfile = {business:'',audience:'',goals:'',style:'',rules:''};
export type MarketingPost = {day:number;title:string;purpose:string;format:'image'|'video'|'text';caption:string;visualBrief:string;needsConfirmation:string[]};
export type MarketingOutput = {reply:string;posts:MarketingPost[];questions:string[]};
export type MarketingRun = {id:string;mode:'chat'|'plan';message:string;start_date:string;profile_revision:number;knowledge_version:string;state:'generating'|'complete'|'failed';output:MarketingOutput|null;error_code:string|null;created_at:string};
export type MarketingState = {company:'alislah';profile:MarketingProfile;revision:number;runs:MarketingRun[];total:number;page:number;knowledgeAvailable:boolean;knowledgeVersion:string};
const secret = /sk-(?:proj-)?[a-z0-9_-]{20,}|EA[a-z0-9]{40,}|Bearer\s+\S+|BEGIN.*PRIVATE KEY/i;
export function safeText(value:unknown,max:number,required=true):string {
 if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)||secret.test(value))throw Error('INVALID_MARKETING_INPUT');
 const result=value.trim();if(required&&!result)throw Error('INVALID_MARKETING_INPUT');return result;
}
export function marketingProfile(value:unknown):MarketingProfile {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_MARKETING_INPUT');
 const v=value as Record<string,unknown>;if(Object.keys(v).length!==profileFields.length||Object.keys(v).some(k=>!profileFields.includes(k as typeof profileFields[number])))throw Error('INVALID_MARKETING_INPUT');
 const result=Object.fromEntries(profileFields.map(k=>[k,safeText(v[k],4000,false)])) as MarketingProfile;
 if(JSON.stringify(result).length>14000)throw Error('INVALID_MARKETING_INPUT');return result;
}
export function marketingDate(value:unknown):string {
 if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw Error('INVALID_MARKETING_INPUT');return value;
}
function list(value:unknown):string[]{if(!Array.isArray(value)||value.length>8)throw Error('MARKETING_RESPONSE_INVALID');return value.map(v=>safeText(v,500));}
export function marketingOutput(value:unknown,mode:'chat'|'plan'):MarketingOutput {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('MARKETING_RESPONSE_INVALID');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).some(k=>!['reply','posts','questions'].includes(k))||!Array.isArray(v.posts)||v.posts.length!==(mode==='plan'?7:0))throw Error('MARKETING_RESPONSE_INVALID');
 const posts=v.posts.map((raw,i)=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('MARKETING_RESPONSE_INVALID');
  const p=raw as Record<string,unknown>;
  if(Object.keys(p).some(k=>!['day','title','purpose','format','caption','visualBrief','needsConfirmation'].includes(k))||p.day!==i+1||!['image','video','text'].includes(String(p.format)))throw Error('MARKETING_RESPONSE_INVALID');
  return {day:i+1,title:safeText(p.title,180),purpose:safeText(p.purpose,500),format:p.format as MarketingPost['format'],caption:safeText(p.caption,2400),visualBrief:safeText(p.visualBrief,1200),needsConfirmation:list(p.needsConfirmation)};
 });
 return {reply:safeText(v.reply,6000),posts,questions:list(v.questions)};
}
export function postDate(start:string,day:number){const d=new Date(start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+day-1);return d.toISOString().slice(0,10);}
