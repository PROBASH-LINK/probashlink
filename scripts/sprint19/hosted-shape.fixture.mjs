// Only called with the test-owned local Unix socket cluster. Temporarily withhold the
// five catalog-absent names; do not remove or replace any production dependency.
export const sourceNames=['lead_routing.marketplace_ad_lead','lead_routing.marketplace_work_items',
 'lead_routing.phase4_inquiry_facts','lead_routing.phase4_staff_roster','public.app_marketplace_save_work'];

export async function withholdSources(client) {
 const held=[];
 for(const id of sourceNames){
  const [schema,name]=id.split('.'),temporary='s19_fixture_hidden_'+name;
  const {rows}=await client.query('select n.nspname,c.relname,c.relkind from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.oid=to_regclass($1)',[id]);
  for(const r of rows){
    if(!['v','r'].includes(r.relkind))throw Error('Unexpected source relation kind');
    const type=r.relkind==='v'?'view':'table';
    await client.query('alter '+type+' '+id+' rename to '+temporary);
    held.unshift('alter '+type+' '+schema+'.'+temporary+' rename to '+name);
  }
  const fns=(await client.query('select oidvectortypes(p.proargtypes) types from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname,p.proname)=($1,$2)',[schema,name])).rows;
  for(const {types} of fns){
    if(!/^[a-z0-9, \[\]]*$/.test(types))throw Error('Unexpected test function type');
    await client.query('alter function '+id+'('+types+') rename to '+temporary);
    held.unshift('alter function '+schema+'.'+temporary+'('+types+') rename to '+name);
  }
 }
 return async()=>{for(const sql of held)await client.query(sql);};
}
