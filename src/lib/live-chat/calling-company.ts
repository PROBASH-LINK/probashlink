export type CallingCompany='alislah'|'mahmuda'|'ayman'|'thawabet';
export const callingCompany=(value:unknown):CallingCompany=>value==='mahmuda'||value==='ayman'||value==='thawabet'?value:'alislah';
export const callingEndpoint=(company:CallingCompany)=>company==='alislah'?'/api/live-chat/calling':`/api/companies/${company}/calling`;
export const callingPage=(pathname:string)=>pathname==='/management/dashboard/whatsapp-calls'||/^\/management\/companies\/(?:mahmuda|ayman|thawabet)\/calls$/.test(pathname);
export const callingPathCompany=(pathname:string):CallingCompany=>callingCompany(/^\/management\/companies\/(mahmuda|ayman|thawabet)(?:\/|$)/.exec(pathname)?.[1]);
