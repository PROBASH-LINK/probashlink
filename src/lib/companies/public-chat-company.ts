import {isCompanyId,type CompanyId} from './catalog';
import {workspaceHostMatches} from '../security/workspace-origin';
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
export function publicRequestCompany(request:Request,requested?:unknown):CompanyId|null {
 const url=new URL(request.url);
 if(url.protocol!=='https:'||url.port||!workspaceHostMatches(request))return null;
 return publicChatCompany(url.hostname,requested);
}
export function publicChatOrigin(request:Request):boolean {
 return publicRequestCompany(request)!==null&&request.headers.get('sec-fetch-site')!=='cross-site'&&
   request.headers.get('origin')===new URL(request.url).origin;
}
