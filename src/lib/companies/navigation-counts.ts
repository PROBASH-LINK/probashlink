import type {IsolatedCompanyId} from './catalog';

/** Navigation attention count, not the number of lead records or chat rows. */
export function companyAttentionTotal(value:unknown,company:IsolatedCompanyId):number{
 const data=value as {company?:unknown;counts?:Record<string,unknown>}|null;
 const counts=data?.counts;
 if(data?.company!==company||!counts||['unread','newLeads','overdue','groupUnread','total'].some(key=>!Number.isSafeInteger(counts[key])||Number(counts[key])<0)
  ||counts.total!==Number(counts.unread)+Number(counts.newLeads)+Number(counts.overdue)+Number(counts.groupUnread))throw Error('COUNT_UNAVAILABLE');
 return Number(counts.total);
}
