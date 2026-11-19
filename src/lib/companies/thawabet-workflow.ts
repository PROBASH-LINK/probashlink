import type {IsolatedCompanyId} from './catalog';
export type PoliceStatus='YES'|'NO';

/** Retain the request ID until the server acknowledges this exact record change. */
export function companyPoliceUpdater(company:IsolatedCompanyId,transport:typeof fetch=fetch) {
  const pending=new Map<string,string>();
  return async (id:number,expected:string|null,value:PoliceStatus) => {
    if(!Number.isSafeInteger(id)||id<1||!['YES','NO'].includes(value))throw Error('INVALID_WORKFLOW_VALUE');
    const attempt=JSON.stringify([id,expected,value]);
    const requestId=pending.get(attempt)??crypto.randomUUID();
    pending.set(attempt,requestId);
    const response=await transport(`/api/companies/${company}/update`,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'workflow.update',requestId,id,field:'police_status',expected,value}),cache:'no-store',signal:AbortSignal.timeout(40000)});
    const saved=await response.json();
    if(response.status===409)throw Error('রেকর্ড বদলেছে। রিফ্রেশ করে আবার খুলুন।');
    if(!response.ok||saved?.saved!==true||saved.company!==company||saved.id!==id||saved.field!=='police_status'||saved.value!==value)
      throw Error('পরিবর্তনটি যাচাই করা যায়নি।');
    pending.delete(attempt);
  };
}

export function thawabetPoliceUpdater(transport:typeof fetch=fetch) {
  return companyPoliceUpdater('thawabet',transport);
}
