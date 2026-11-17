import {isCompanyId,type CompanyId} from './catalog';
/** Public brand selection is independent of staff authorization. Cookies remain tenant-bound. */
export function publicChatCompany(host:string,requested:unknown):CompanyId|null {
 const value=host.toLowerCase().replace(/^www\./,'').split(':')[0];
 if(value==='thawabetra.com')return requested===undefined||requested==='thawabet'?'thawabet':null;
 if(value==='srprl33.com')return requested===undefined||requested==='srp'?'srp':null;
 if(value==='flyayman.com')return requested===undefined||requested==='ayman'?'ayman':null;
 if(value==='mahmudaglobal.com')return requested===undefined||requested==='mahmuda'?'mahmuda':null;
 if(value==='alislahint.com'||value==='probashlink.com')return requested===undefined?'alislah':isCompanyId(requested)?requested:null;
 return null;
}
export function publicChatOrigin(request:Request):boolean {
 try{const origin=new URL(request.headers.get('origin')||'');const url=new URL(request.url);const host=request.headers.get('host')||url.host;
 return origin.protocol==='https:'&&origin.host.toLowerCase()===host.toLowerCase()&&publicChatCompany(host,undefined)!==null;
 }catch{return false;}
}
