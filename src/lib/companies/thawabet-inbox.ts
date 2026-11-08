export function verifiedThawabetInbox(data:unknown){
 const value=data as {company?:unknown;rows?:Record<string,unknown>[];counts?:Record<string,unknown>;eligible?:Record<string,unknown>[];controlsAvailable?:unknown};
 if(!value||value.company!=='thawabet'||!Array.isArray(value.rows)||value.rows.length>100000||new Set(value.rows.map(row=>row?.id)).size!==value.rows.length||value.rows.some(row=>typeof row?.id!=='string')
  ||!value.counts||['unread','newLeads','overdue','groupUnread','total'].some(key=>!Number.isSafeInteger(value.counts?.[key])||(value.counts![key] as number)<0)
  ||value.counts.total!==Number(value.counts.unread)+Number(value.counts.newLeads)+Number(value.counts.overdue)+Number(value.counts.groupUnread)
  ||!Array.isArray(value.eligible)||typeof value.controlsAvailable!=='boolean')throw Error('Could not verify company inbox.');
 return {rows:value.rows,counts:value.counts,eligible:value.controlsAvailable?value.eligible:[],controlsAvailable:value.controlsAvailable};
}
