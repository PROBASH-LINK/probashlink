export type AymanProviderSelftest={
 company:'ayman';checkedAt:string;
 openai:{ready:boolean;model:'gpt-6.1-sol';status:number|null;errorCode:number|null};
 messenger:{configured:boolean;pageMatches:boolean;appMatches:boolean;permissionsReady:boolean;messagesSubscribed:boolean;feedSubscribed:boolean;status:number|null;errorCode:number|null};
 whatsapp:{configured:boolean;ready:boolean;wabaMatches:boolean;phoneMatches:boolean;appMatches:boolean;permissionsReady:boolean;cloudApi:boolean|null;businessApp:boolean|null;status:number|null;errorCode:number|null};
 signedDispatch:{accepted:boolean;status:number|null;errorCode:number|null};
};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('INVALID_PROVIDER_SELFTEST');return v as Record<string,unknown>;};
const flag=(r:Record<string,unknown>,key:string):boolean=>{if(typeof r[key]!=='boolean')throw Error('INVALID_PROVIDER_SELFTEST');return r[key] as boolean;};
const optionalFlag=(r:Record<string,unknown>,key:string):boolean|null=>r[key]===null?null:flag(r,key);
const code=(r:Record<string,unknown>,key:string,status=false):number|null=>{
 const v=r[key];if(v===null)return null;
 if(!Number.isSafeInteger(v)||(v as number)<(status?100:0)||(v as number)>(status?599:2147483647))throw Error('INVALID_PROVIDER_SELFTEST');
 return v as number;
};
/** Rebuild an exact safe projection. Unknown provider fields never reach a browser. */
export function aymanProviderSelftest(value:unknown):AymanProviderSelftest{
 const r=object(value),a=object(r.openai),m=object(r.messenger),w=object(r.whatsapp),s=object(r.signedDispatch);
 if(r.company!=='ayman'||typeof r.checkedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.checkedAt)||!Number.isFinite(Date.parse(r.checkedAt))||a.model!=='gpt-6.1-sol')throw Error('INVALID_PROVIDER_SELFTEST');
 return {company:'ayman',checkedAt:r.checkedAt,
  openai:{ready:flag(a,'ready'),model:'gpt-6.1-sol',status:code(a,'status',true),errorCode:code(a,'errorCode')},
  messenger:{configured:flag(m,'configured'),pageMatches:flag(m,'pageMatches'),appMatches:flag(m,'appMatches'),permissionsReady:flag(m,'permissionsReady'),messagesSubscribed:flag(m,'messagesSubscribed'),feedSubscribed:flag(m,'feedSubscribed'),status:code(m,'status',true),errorCode:code(m,'errorCode')},
  whatsapp:{configured:flag(w,'configured'),ready:flag(w,'ready'),wabaMatches:flag(w,'wabaMatches'),phoneMatches:flag(w,'phoneMatches'),appMatches:flag(w,'appMatches'),permissionsReady:flag(w,'permissionsReady'),cloudApi:optionalFlag(w,'cloudApi'),businessApp:optionalFlag(w,'businessApp'),status:code(w,'status',true),errorCode:code(w,'errorCode')},
  signedDispatch:{accepted:flag(s,'accepted'),status:code(s,'status',true),errorCode:code(s,'errorCode')},
 };
}
export function aymanProviderSelftestCommand(body:Record<string,unknown>){
 if(Object.keys(body).length!==1||body.operation!=='inspect')throw Error('INVALID_INPUT');
 return {operation:'inspect'} as const;
}
export type AymanWhatsappConnect={company:'ayman';operation:'connect-whatsapp';connected:boolean;callbackVerified:boolean;phoneOverrideSafe:boolean;status:number|null;errorCode:number|null};
export function aymanWhatsappConnect(value:unknown):AymanWhatsappConnect{
 const r=object(value);if(r.company!=='ayman'||r.operation!=='connect-whatsapp')throw Error('INVALID_WHATSAPP_CONNECT');
 return {company:'ayman',operation:'connect-whatsapp',connected:flag(r,'connected'),callbackVerified:flag(r,'callbackVerified'),phoneOverrideSafe:flag(r,'phoneOverrideSafe'),status:code(r,'status',true),errorCode:code(r,'errorCode')};
}
export function aymanWhatsappConnectCommand(body:Record<string,unknown>){
 if(Object.keys(body).length!==2||body.operation!=='connect-whatsapp'||body.confirm!==true)throw Error('INVALID_INPUT');
 return {operation:'connect-whatsapp'} as const;
}
