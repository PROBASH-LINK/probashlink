import type {ChatMessage} from './messages';
export function takamolMessageButtons(m:ChatMessage){
 if(m.sender_type!=='agent'||m.media?.source!=='takamol'||!Array.isArray(m.media?.template_buttons))return [];
 return m.media.template_buttons.flatMap((b:unknown)=>{
  if(!b||typeof b!=='object')return [];const v=b as Record<string,unknown>;
  if(v.type!=='url'||typeof v.text!=='string'||!v.text.trim()||v.text.length>40||typeof v.url!=='string')return [];
  try{const u=new URL(v.url);if(u.origin!=='https://probashlink.com'||u.username||u.password||u.search||u.hash||!(/^\/takamol-pay\/[a-f0-9]{64}$/.test(u.pathname)||/^\/takamol-account\/(?:[a-f0-9-]{36}|[a-f0-9]{64})$/.test(u.pathname)||u.pathname==='/management/dashboard/passports/workflow'))return [];return [{text:v.text,url:u.href}];}catch{return [];}
 }).slice(0,3);
}
