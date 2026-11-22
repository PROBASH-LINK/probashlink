// Isolated PG17 copy of Central's routing authority as it was read from the hosted catalog on 21 November 2026.
// Every definition this package replaces or relies on is compared with the hosted md5 before a test runs.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {marketplaceReplyInboxSql} from '../../scripts/lead-routing/build-marketplace-reply-inbox.mjs';
import {earlyNativeDatabase,fixtureHostedPins} from './early-native-database.mjs';
import {liveReportInputs} from './recorded-report-fixture.mjs';

export const account='1316430438228100';
const source=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
export const packageFile=name=>source('scripts/lead-routing/central-default-agency/'+name+'.sql');

// md5(pg_get_functiondef(...)) of Central qxuxaymcsrjpzjserwzd, read-only catalog query, before this package.
export const hostedDefinitions={
  'public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)':'8b3470fa13bd0d6ea6654efb673770f1',
  'lead_routing.assign_pending(bigint,text)':'c15b13600b63893e35ef4b6a65770cba',
  'lead_routing.marketplace_operating_threads(text,bigint)':'5426ed6b5893cb3cf5c10fd0de92321b',
  'public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)':'90a3208d4457f5894f5ff930cb23f5be',
  'lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)':'f52979a548877025d0dd75fa5fb2c90a',
  'lead_routing.process_due_wa_messages()':'461b7f0fa36784e5343b7959c497f739',
  'lead_routing.persist_message(text,text,text,timestamptz,jsonb)':'4225cd54036b7c98c734ae5c53fdd275',
  'lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)':'b17f39bbfd34f093a83aac15704f0ec3',
  'lead_routing.marketplace_open(text,text,text,text,text,text,text)':'ee88aacff23873b1dffac8a42f1a89d7',
  'lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)':'28a792d69f9cecc809fb58ff57c75053',
  'lead_routing.marketplace_complete_context(bigint,text,text,text,text)':'61a48dc522fee127c3e4f93e5a9ade6b',
  'lead_routing.marketplace_stage_triage()':'bb889d5af53bab9f34c4caa68c8a5089',
  'lead_routing.marketplace_localize_initial_reply()':'bc4a5f5b9c68305f5dd99e8b16fcbd13',
  'lead_routing.marketplace_route_new_handover()':'5bfbd23b39be0bcf3a4e8ce3b6dfe260',
  'lead_routing.marketplace_handoff_agencies(text)':'84cad992d942a7ea5e8338d4fbfe4f28',
  'lead_routing.marketplace_handoff_words(text)':'d80e4dd1cdfbba27e079424be685630d',
  'lead_routing.journal_owner()':'77e4d28620cc623b87ef2def54be3822',
  'lead_routing.notify_communication_inbox()':'8b8ff18dbe1cab247b433b41342a5b3a',
  'lead_routing.official_whatsapp_preference()':'bb7cd95262515e119e48ed2488f944e6',
  'lead_routing.mahmuda_legacy_preference(text)':'8d83bfcac6579bc11757922c38025cad',
  'lead_routing.mahmuda_legacy_inbound(text,text,text,text,timestamptz,jsonb,boolean)':'b7c4da44c62eaa7270cc2c1ceb93aef7',
  'lead_routing.current_staff_can_receive(text,text,uuid)':'f65974b033eeb2bbeff99ebebbc956b1',
  'lead_routing.refresh_marketplace_directory(boolean)':'fc0ff183678f4acd0a9844f5a2cc354b',
  'lead_routing.marketplace_directory_staff()':'6152b755ae5aa707e163de74b357f0cc',
  'lead_routing.marketplace_receiving_directory_staff()':'3cddc09a8a2415d7b862a3ce81db968d',
  'lead_routing.assign_campaign_pending(bigint,text)':'9f90226105306c2dc8475b7055365ff7',
  'lead_routing.mahmuda_chats_owned(text,boolean,bigint)':'63086990f2eeff6677dafa44ba93e45c',
  'lead_routing.reply_inbox_routes(bigint)':'33fb2c0f773082118b7b9d9beee5f23c',
  'lead_routing.reply_inbox_staff(text)':'230b5e306d80167a2715c09ec736ca6d',
  'lead_routing.marketplace_transport_target(bigint)':'17df985e37013a44859c4f6495c6fc83',
  'lead_routing.marketplace_operating_conditions(text,bigint)':'ea52925157fa50fd746d23745727ded2',
  'lead_routing.marketplace_due_internal_notices(text,bigint)':'06bbe7594e70350ee630e186755bf953',
  'lead_routing.marketplace_communication_facts(bigint)':'55ab19aae0cbc9b8257a9dcd025b29d0',
  'lead_routing.owner_scope(bigint,uuid)':'749ec6115906896057c5b2eea44acaa3',
  'lead_routing.require_inquiry_reviewer(uuid)':'1a4c0dd34a9c642be2cb67844d9b81cd',
  'lead_routing.require_marketplace_master(uuid)':'17b645f3a6a8aea670249d9237bae584',
  'lead_routing.require_marketplace_writes()':'fcda106eb6ea6ddf946022b2cc59d061',
  'public.app_marketplace_operations_tick()':'f89fd55f3a31078c98ea2fbb093f362a',
  'public.app_marketplace_agent_begin(uuid,uuid,text,text,text)':'411e6cff8a628e0786877bd28eadd34c',
  'public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text)':'0a36a563e72cf19ca948445b89f74576',
  'public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean)':'ae9e71d37fcb9bbb16b8cc7f93b82bd4',
  'public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint)':'d5a292dd1ee95be07f7453ffadfc0f1f',
  'public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean)':'a1f78cca49f99dfab9d0ae3855597de6',
  'public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)':'aaddeb96265ce537c4fe912ecec56688',
  'public.app_marketplace_verified_reply(text,bigint,bigint,uuid,uuid)':'526f811621c1bb1f6f5711890c316df9',
  'public.app_marketplace_staff_reply(text,bigint,uuid,text)':'367ea9561e8332d457dbde157678a770',
  'public.app_marketplace_staff_scope(text,bigint,bigint)':'d43512a06b49d41454b9ff2796b17d79',
};

export async function hostedDigests(db,signatures=Object.keys(hostedDefinitions)){
  const found={};
  for(const signature of signatures){
    found[signature]=(await db.query('select md5(pg_get_functiondef(to_regprocedure($1))) as digest',[signature])).rows[0].digest;
  }
  return found;
}

/** Central as hosted: MAHMUDA legacy-inquiry package, assigned-chats migration, operations and handover included. */
export async function centralDefaultDatabase(){
  const base=await earlyNativeDatabase({baseOnly:true,encoding:'UTF8'});
  const {db}=base;
  try{
    // Reconstruct only the historical CRM projection read by the hosted opt-out check.
    await db.exec(`alter table ai_private.delivery_jobs add column event_time timestamptz;
      alter table public.whatsapp_messages add column created_at timestamptz default now(),add column content text,add column message_type text default 'text';
      create table public.leads(id bigint primary key,mobile text);
      create table ai_private.lead_work(lead_id bigint,customer_opt_in boolean,opted_out_at timestamptz,closed_at timestamptz);
      create function ai_private.ops_phone(p text) returns text language sql immutable set search_path to '' as $function$
 select case when x~'^01[3-9][0-9]{8}$' then '88'||x when x~'^1[3-9][0-9]{8}$' then '880'||x else x end from (select regexp_replace(coalesce(p,''),'[^0-9]','','g') x) a;
$function$;`);
    await liveReportInputs(db);
    await db.exec(await fixtureHostedPins(db,await marketplaceReplyInboxSql('repair')));
    await db.exec(await source('scripts/lead-routing/bootstrap-information-routing.sql'));
    const handover=await source('supabase/migrations/20261120113058_marketplace_requested_human_assignment.sql');
    const allocator=handover.match(/do \$patch\$ declare f regprocedure:=to_regprocedure\('lead_routing\.assign_pending\(bigint,text\)'\);[\s\S]+?end \$patch\$;/i);
    assert.ok(allocator,'hosted allocator patch');
    await db.exec(allocator[0]);
    await db.query("insert into ai_private.channels values($1,'whatsapp',true,now(),now())",[account]);
    await db.exec('update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true');
    for(const name of ['01-preflight','02-install','03-postcheck'])
      await db.exec(await source('scripts/lead-routing/mahmuda-legacy-inquiry/'+name+'.sql'));
    await db.exec(await source('supabase/migrations/20261121072711_mahmuda_assigned_chats.sql'));
    for(const name of ['20261120112246_marketplace_grounded_intake','20261120112537_marketplace_operations_sla','20261120113608_marketplace_sla_reactivation'])
      await db.exec(await source('supabase/migrations/'+name+'.sql'));
    // The hosted handover trigger, without re-running the allocator patch applied above.
    const start=handover.indexOf('create function lead_routing.marketplace_handoff_words'),end=handover.indexOf('do $patch$');
    assert.ok(start>0&&end>start,'hosted handover trigger');
    await db.exec('begin;set local search_path=pg_catalog,lead_routing;'+handover.slice(start,end)+'commit;');
    assert.deepEqual(await hostedDigests(db),hostedDefinitions,'fixture differs from the hosted Central definitions');
    return base;
  }catch(error){await base.close();throw error;}
}

/** Adds eligible MAHMUDA Staff with the same facts the hosted allocator and the Inbox both read. */
export async function addMahmudaStaff(db,ids){
  const subjects={};
  for(const id of ids){
    const subject=randomUUID();subjects[id]=subject;
    await db.query('insert into auth.users values($1,now(),false,null,null)',[subject]);
    await db.query("insert into mahmuda.staff_list(id,role,on_ad) values($1,'Staff',true)",[Number(id)]);
    await db.query("insert into mahmuda_private.memberships values($1,$2,'staff',true,now(),$1)",[subject,Number(id)]);
    await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,
        staff_role,active,lead_permission,suspended,on_leave,availability_source,central_directory_member)
      values('mahmuda',$1,$2,$3,now()+interval '1 day',true,true,'Staff',true,true,false,false,'live_crm',true)`,[String(id),Number(id),subject]);
    await db.query("insert into ai_private.test_chat_eligible(agency,staff) values('mahmuda',$1)",[String(id)]);
  }
  return subjects;
}
