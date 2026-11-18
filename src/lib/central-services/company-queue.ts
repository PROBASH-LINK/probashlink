import type {CentralCursor,CentralSnapshot} from './contracts';
import type {CentralCompany} from './model';

type CompanyPage={company:CentralCompany;page:CentralSnapshot|null};
const fraction=(iso:string)=>Number((iso.match(/\.(\d+)/)?.[1]??'').padEnd(6,'0').slice(3,6));

export function mergeCentralCompanyPages(userId:string,pages:CompanyPage[],limit:number,cursor:CentralCursor|null): CentralSnapshot|null {
 const available=pages.flatMap(({page})=>page&&!Array.isArray(page.config)?[page]:[]);
 if(!available.length||!Number.isSafeInteger(limit)||limit<1||limit>50)return null;
 const unavailable=pages.filter(s=>!s.page).map(s=>s.company);
 const sorted=available.flatMap(page=>page.orders).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||
  fraction(b.createdAt)-fraction(a.createdAt)||(a.id<b.id?1:a.id>b.id?-1:a.company<b.company?1:a.company>b.company?-1:0));
 const orders=sorted.slice(0,limit);
 const positions={...cursor?.positions};
 if(cursor&&!cursor.positions)for(const {company} of pages)positions[company]={createdAt:cursor.createdAt,id:cursor.id};
 for(const o of orders)positions[o.company]={createdAt:o.createdAt,id:o.id};
 const last=orders.at(-1);
 const nextCursor=!unavailable.length&&last&&(sorted.length>limit||available.some(p=>p.nextCursor))?{createdAt:last.createdAt,id:last.id,positions}:null;
 return {context:{company:'all',role:'master',userId},config:available.flatMap(p=>p.config),orders,nextCursor,unavailable};
}
