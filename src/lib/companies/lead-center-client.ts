import type {IsolatedCompanyId} from './catalog';
const pending=new Map<string,string>();
export async function readCompanyLeadCenter(section:string,filters:Record<string,string>={},signal?:AbortSignal,company:IsolatedCompanyId='thawabet'){
 const response=await fetch(`/api/companies/${company}/lead-center?${new URLSearchParams({...filters,section})}`,{cache:'no-store',signal:signal??AbortSignal.timeout(40000)});
 const data=await response.json();
 if(!response.ok||data.company!==company)throw Error(response.status===401?'Please sign in again.':response.status===403?'You cannot access these company records.':'Could not load records. Please retry.');
 if(section==='controls'&&!Array.isArray(data.eligible)||section==='followups'&&(!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||!data.counts)||section==='report'&&(!data.totals||!Array.isArray(data.staffOptions)||!Array.isArray(data.sourceOptions)||!Array.isArray(data.staff)||!Array.isArray(data.sources)))throw Error('Could not verify company records.');
 if(section==='health'&&(!Array.isArray(data.staff)||![data.eligible,data.ads_off,data.unassigned,data.new_chats_today,data.issues].every(value=>Number.isSafeInteger(value)&&value>=0)||(data.failed_alerts!==null&&(!Number.isSafeInteger(data.failed_alerts)||data.failed_alerts<0))))throw Error('Could not verify company report.');
 return data;
}
export async function saveCompanyLeadAction(action:string,data:Record<string,unknown>,company:IsolatedCompanyId='thawabet'){
 const key=JSON.stringify([company,action,data]);const requestId=pending.get(key)??crypto.randomUUID();pending.set(key,requestId);
 const response=await fetch(`/api/companies/${company}/lead-center`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data,requestId}),signal:AbortSignal.timeout(40000)});
 const result=await response.json();
 if(!response.ok||result.company!==company||result.success!==true)throw Error(result.error==='FOLLOWUP_CHANGED'||result.error==='ASSIGNMENT_CHANGED'?'Details changed. Refresh and try again.':'Could not save. Your entries are kept.');
 pending.delete(key);window.dispatchEvent(new Event(`${company}-records-updated`));return result;
}
