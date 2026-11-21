import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {routine} from '../../scripts/lead-routing/build-recorded-staff-inbox.mjs';

const migration=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const src=name=>readFile(new URL('../../scripts/lead-routing/'+name,import.meta.url),'utf8');
function statement(sql,prefix){
  const index=sql.toLowerCase().indexOf(prefix);
  assert.ok(index>=0,prefix);
  return sql.slice(index,sql.indexOf(';',index)+1);
}
// Reconstruct only the approved live report inputs on native, disposable PG17.
export async function liveReportInputs(db){
  const work=await migration('20261121005000_phase3_assigned_inquiry_work.sql');
  const facts=await migration('20261121006000_phase4_inquiry_facts.sql');
  const dashboard=await migration('20261121004200_phase2_routing_dashboard.sql');
  const lifecycle=await migration('20261120113451_marketplace_resolution_reply_revision.sql');
  await db.exec(statement(work,'create table lead_routing.marketplace_inquiry_work')+
    'alter table lead_routing.marketplace_inquiry_work enable row level security;'+
    'alter table lead_routing.conversation add column marketplace_wait_reason text;'+
    'alter table lead_routing.audit add column communication_event_count bigint;'+
    'alter table lead_routing.marketplace_transport_attempt add column if not exists known_by timestamptz;'+
    statement(facts,'alter table lead_routing.send_attempt add column graph_accepted_at')+
    statement(facts,'alter table lead_routing.marketplace_transport_attempt add column graph_accepted_at'));
  const old=(await db.query("select pg_get_viewdef('lead_routing.staff_duty_setup'::regclass) as sql")).rows[0].sql;
  await db.exec('create view lead_routing.staff_identity_duty_setup with(security_invoker=true) as '+old+
    statement(dashboard,'create view lead_routing.marketplace_assignment_details')+
    routine(lifecycle,'lead_routing.marketplace_communication_facts').ddl+
    ';revoke all on function lead_routing.marketplace_communication_facts(bigint) from public,anon,authenticated,service_role;'+
    statement(facts,'create view lead_routing.phase4_human_replies').replace('phase4_human_replies','recorded_report_human_replies')+
    routine(work,'lead_routing.marketplace_followup_flags').ddl.replace('marketplace_followup_flags','recorded_report_followup_flags').replace("p_status<>'completed'","p_status is distinct from 'completed'")+
    'revoke all on function lead_routing.recorded_report_followup_flags(boolean,text,timestamptz,timestamptz) from public,anon,authenticated,service_role;'+await src('recorded-report-inputs.sql'));
}
