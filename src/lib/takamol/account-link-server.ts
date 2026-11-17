import 'server-only';
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {createClient} from '@supabase/supabase-js';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';

export const accountLinkHeaders={...privateHeaders,'X-Robots-Tag':'noindex, nofollow','Cross-Origin-Resource-Policy':'same-origin'};
export type AccountLinkReady={status:'ready';id:string;company:'alislah';passportId:number;name:string;passportNo:string;stage:'account_pending';revision:number};
export type AccountLinkContext=AccountLinkReady|{status:'submitted'};
export const validAccountToken=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

// An additional instance-local cost bound; authorization and one-time consumption
// are enforced durably by the scoped database capability, not by this map.
const windows=new Map<string,{started:number;count:number}>();
const clientWindows=new Map<string,{started:number;count:number}>();
function clientBudget(request:Request){
 // Hosting's forwarded address is used only as a cost throttle, never identity
 // or authority. Store a digest and bound the map even under many client IPs.
 const candidate=(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'').split(',')[0].trim();
 const address=isIP(candidate)?candidate:'unavailable',key=createHash('sha256').update('account-request:'+address).digest('hex'),now=Date.now();
 for(const [entry,value]of clientWindows)if(now-value.started>=60000)clientWindows.delete(entry);
 const current=clientWindows.get(key);
 if(current){if(current.count>=120)throw new AccessError(429,'ACCOUNT_LINK_TRY_LATER');current.count++;return;}
 if(clientWindows.size>=1000)clientWindows.delete(clientWindows.keys().next().value!);
 clientWindows.set(key,{started:now,count:1});
}
export function accountLinkHash(token:unknown,operation:'context'|'file'|'submit'){
 if(!validAccountToken(token))throw new AccessError(404,'ACCOUNT_LINK_UNAVAILABLE');
 const hash=createHash('sha256').update('takamol-account:'+token).digest('hex'),now=Date.now(),key=operation+':'+hash;
 for(const [entry,value]of windows)if(now-value.started>=60000)windows.delete(entry);
 const current=windows.get(key),limit=operation==='submit'?5:operation==='file'?12:60;
 if(current&&now-current.started<60000){if(current.count>=limit)throw new AccessError(429,'ACCOUNT_LINK_TRY_LATER');current.count++;}
 else{if(windows.size>=1000)windows.delete(windows.keys().next().value!);windows.set(key,{started:now,count:1});}
 return hash;
}
export function accountLinkService(request:Request){
 if(process.env.TAKAMOL_ACCOUNT_API_ENABLED!=='true'||process.env.TAKAMOL_ACCOUNT_LINK_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 if(request.method!=='POST'||!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
 clientBudget(request);
 const url=takamolStorageOrigin();
 if(process.env.NEXT_PUBLIC_SUPABASE_URL!==url||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 return createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
}
export function accountLinkRpcFailure(error:{code?:string}):never{
 throw new AccessError(error.code==='PT404'?404:error.code==='PT409'?409:error.code==='P0429'?429:error.code==='22023'?400:error.code==='42501'?403:503,'ACCOUNT_LINK_UNAVAILABLE');
}
export function accountLinkContext(value:unknown):AccountLinkContext{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new AccessError(503,'ACCOUNT_LINK_UNAVAILABLE');
 const v=value as Record<string,unknown>;
 // Explicit allowlists ensure a future RPC change cannot expose saved credentials.
 if(v.status==='submitted')return {status:'submitted'};
 if(v.status!=='ready'||!isUuid(v.id)||v.company!=='alislah'||!Number.isSafeInteger(v.passportId)||Number(v.passportId)<1||typeof v.name!=='string'||!v.name.trim()||v.name.length>300||typeof v.passportNo!=='string'||!v.passportNo.trim()||v.passportNo.length>50||v.stage!=='account_pending'||!Number.isSafeInteger(v.revision)||Number(v.revision)<1)throw new AccessError(503,'ACCOUNT_LINK_UNAVAILABLE');
 return {status:'ready',id:v.id,company:'alislah',passportId:Number(v.passportId),name:v.name,passportNo:v.passportNo,stage:'account_pending',revision:Number(v.revision)};
}
export function accountLinkFailure(error:unknown){
 const response=accessFailure(error);for(const [key,value]of Object.entries(accountLinkHeaders))response.headers.set(key,value);return response;
}
