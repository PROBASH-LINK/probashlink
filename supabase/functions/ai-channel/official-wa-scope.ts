/** A shared app can receive multiple WABAs in one signed envelope. Check only
 * claims to the official phone; every other account keeps its existing route. */
export function officialWhatsAppScopeMatches(input:unknown):boolean {
  type Row=Record<string,unknown>;
  const record=(value:unknown):Row=>value!==null && typeof value==='object' && !Array.isArray(value)?value as Row:{};
  const root=record(input);
  if(root.object!=='whatsapp_business_account' || !Array.isArray(root.entry))return true;
  for(const item of root.entry){
    const entry=record(item);
    if(!Array.isArray(entry.changes))continue;
    for(const item of entry.changes){
      const change=record(item),value=record(change.value);
      if(record(value.metadata).phone_number_id!=='1316430438228100')continue;
      if(entry.id!=='1388377416316756')return false;
      if((change.field==='messages' || change.field==='calls') && value.messaging_product!=='whatsapp')return false;
    }
  }
  return true;
}
