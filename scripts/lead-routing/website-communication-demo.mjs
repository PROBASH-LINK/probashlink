/** Disposable loopback RPC fixture used by the canonical npm dev demo. */
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from '../../tests/lead-routing/central-marketplace-fixture.mjs';

import {setupInformationDirectory} from '../../tests/lead-routing/information-routing-fixture.mjs';

const db=new PGlite();
await setup(db);
await db.exec(`create table if not exists public.ai_settings(key text,value text);
  create table if not exists ai_private.channels(channel text,account_id text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
  create table if not exists ai_private.delivery_jobs(channel text,account_id text,peer text);`);
const files=['20261120010000_marketplace_communication','20261120031000_marketplace_transfer_review',
  '20261120032000_marketplace_contact_consent','20261120040000_marketplace_linked_replies',
  '20261120235900_marketplace_communication_monitoring','20261121000000_marketplace_agency_admin_access','20261121000100_marketplace_private_roster_rls'];
for(const name of files){
  const script=await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
  await db.exec(script);
}
await db.exec(`update lead_routing.marketplace_profile set published=false where agency in ('agency-six','agency-seven');
  update lead_routing.marketplace_service set published_at=null;
  update lead_routing.marketplace_agent_control set enabled=true;`);
await setupInformationDirectory(db);
await db.exec(await readFile(new URL('../../supabase/migrations/20261121000200_marketplace_information_routing.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./bootstrap-information-routing.sql',import.meta.url),'utf8'));
for (const migration of [
  '20261121000300_marketplace_setup_editor',
  '20261121003000_marketplace_human_handover',
  '20261121003100_marketplace_web_thread_and_page_binding',
  '20261121004000_phase2_waiting_lead_allocation',
  '20261121004100_phase2_inquiry_conversations',
  '20261121004200_phase2_routing_dashboard',
  '20261121004300_phase2_customer_threads',
]) {
  await db.exec(await readFile(new URL('../../supabase/migrations/'+migration+'.sql',import.meta.url),'utf8'));
}
const endpoints=new Map([
  ['app_marketplace_catalog',[]],
  ['app_marketplace_web_inquiry',['p_session','p_request','p_country','p_work','p_service','p_agency','p_text','p_parent','p_change_preference','p_new_inquiry']],
  ['app_marketplace_web_history',['p_session','p_receipt']],
  ['app_marketplace_web_thread',['p_session','p_receipt']],
  ['app_marketplace_web_open_threads',['p_session','p_before']],
  ['app_marketplace_web_followup',['p_session','p_parent','p_request','p_text']],
  ['app_marketplace_web_contact_token',['p_session','p_receipt','p_confirmed']],
  ['app_marketplace_web_transfer',['p_session','p_receipt','p_request','p_agency','p_confirmed']],
]);
const svc=http.createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const rpc=path.split('/').pop();
  if(req.headers.host!=='127.0.0.1:39808'||req.headers.apikey!=='local-communication-fixture'||
      req.method!=='POST'||path!=='/rest/v1/rpc/'+rpc||!endpoints.has(rpc)){
    res.writeHead(403);res.end();return;
  }
  res.setHeader('Content-Type','application/json');
  try{
    let body='';
    for await(const chunk of req){body+=chunk;if(body.length>12000)throw Error('size');}
    const data=JSON.parse(body),args=endpoints.get(rpc);
    if(Object.keys(data).some(k=>!args.includes(k))) throw Error('fields');
    const list=rpc==='app_marketplace_web_history';
    const statement='select '+(list?'* from ':'')+'public.'+rpc+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')';
    const result=await db.query(statement,args.map(k=>data[k]??null));
    res.end(JSON.stringify(list?result.rows:Object.values(result.rows[0])[0]));
  }catch(error){
    res.writeHead(400);res.end(JSON.stringify({code:error.code||'22023',
      message:error.code==='PT409'?'CHOOSE_INQUIRY':undefined}));
  }
});
svc.listen(39808,'127.0.0.1',()=>console.log('Website demo database ready on loopback'));
