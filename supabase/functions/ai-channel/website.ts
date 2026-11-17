type Data=Record<string,unknown>;
type WebsiteResult=Data&{generate?:boolean;request_id:string;conversation_id:string};
type WebsiteJob={id:string;lease:string;channel:string;account_id:string;peer:string;conversation_id:string;text:string;flow_active:boolean;session_token_hash:string};
type Rpc=(action:string,data:Data)=>Promise<WebsiteResult>;
export async function websiteChat(body:Data,rpc:Rpc,reply:(job:WebsiteJob)=>Promise<string>){
 if(typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))throw Error('INVALID_SESSION');
 if(!['read','message','lead'].includes(String(body.action)))throw Error('INVALID_ACTION');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body.token)))).map(v=>v.toString(16).padStart(2,'0')).join('');
 const data={...body,token:hash};
 const result=await rpc(String(body.action),data);
 if(result.generate){
  let text;try{text=await reply({id:result.request_id,lease:'',channel:'website',account_id:'website',peer:'website',conversation_id:result.conversation_id,text:String(body.text||'আমি আবেদন করতে চাই।'),flow_active:true,session_token_hash:hash});}catch{text='এই মুহূর্তে নিশ্চিত উত্তর দেওয়া যাচ্ছে না। প্রতিনিধির সহায়তার জন্য “Human Agent” বেছে নিন অথবা আবেদন করুন।';}
  await rpc('complete',{token:hash,request_id:body.request_id,text});
  return rpc('read',{token:hash});
 }
 return result;
}






