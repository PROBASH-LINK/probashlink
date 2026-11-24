import {readFile} from 'node:fs/promises';
const sql=path=>readFile(new URL('../../supabase/'+path,import.meta.url),'utf8');
export const channelMigration='20261123215502_sprint16_marketing_channels.sql';
export async function seedMarketingChannels(db){
  await db.exec(`reset role;
    alter table lead_routing.conversation add column if not exists kind text,add column if not exists campaign text;
    create table if not exists lead_routing.campaign_agency(campaign text,agency text,enabled boolean,primary key(campaign,agency));
    alter table lead_routing.campaign_agency enable row level security;
    insert into lead_routing.campaign_agency values('Synthetic recruitment','alislah',true),('Excluded other campaign','alislah',true);
    update lead_routing.conversation set kind='inquiry',campaign=case id when 1602 then 'Synthetic recruitment' else 'Excluded other campaign' end where id in(1301,1602);
    alter table lead_routing.official_meta_reply add column if not exists subject uuid,add column if not exists ownership_version bigint;
    create table if not exists lead_routing.marketplace_handover(conversation bigint primary key,state text,taken_by uuid);
    create table if not exists lead_routing.official_meta_interaction(surface text,provider_id text,inquiry bigint,state text,observed_at timestamptz,detail jsonb,primary key(surface,provider_id));
    create table if not exists lead_routing.official_meta_interaction_action(key uuid,surface text,provider_id text,state text,created_at timestamptz);
    alter table lead_routing.official_meta_interaction enable row level security;
    alter table lead_routing.official_meta_interaction_action enable row level security;
    insert into lead_routing.official_meta_thread(id,inquiry,channel,account,peer) values
      ('46000000-0000-4000-8000-000000000101',1602,'whatsapp','1495328603655136','5550001'),
      ('46000000-0000-4000-8000-000000000102',1602,'messenger','1444015505466912','5550002'),
      ('46000000-0000-4000-8000-000000000103',1301,'messenger','1444015505466912','5550002'),
      ('46000000-0000-4000-8000-000000000104',1602,'whatsapp','wrong-sender','5550001');
    insert into lead_routing.official_meta_event(id,thread,kind,payload,channel,account,peer,received_at)
      select 16000+right(id::text,3)::int,id,'message',
        case when right(id::text,3)='101' then jsonb_build_object('timestamp',extract(epoch from now())::bigint::text,'text',jsonb_build_object('body','STOP'))
          when right(id::text,3)='103' then jsonb_build_object('timestamp',(extract(epoch from now())*1000)::bigint::text,'message',jsonb_build_object('text','STOP'))
          else jsonb_build_object('timestamp',(extract(epoch from now())*1000)::bigint::text,'message',jsonb_build_object('text','SYNTHETIC-SECRET')) end,
        channel,account,peer,now() from lead_routing.official_meta_thread where id::text like '46000000-%';
    insert into lead_routing.official_meta_reply(request_id,thread,body,kind,created_at,status,provider_id,accepted_at)
      values('56000000-0000-4000-8000-000000000101','46000000-0000-4000-8000-000000000101','SYNTHETIC-SECRET','text',now(),'accepted','synthetic-private-id',now());
    update lead_routing.official_meta_reply r set subject=s.auth_user_id,ownership_version=c.version from lead_routing.conversation c
      join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff) where c.id=1602 and r.request_id='56000000-0000-4000-8000-000000000101';
    insert into lead_routing.official_meta_event(id,thread,kind,payload,channel,account,peer,received_at) values
      (16209,'46000000-0000-4000-8000-000000000101','message','{"text":{"body":"SYNTHETIC-SECRET"}}','whatsapp','wrong-sender','5550001',now());
    insert into lead_routing.official_meta_event(id,thread,kind,payload,channel,account,peer,received_at)
      values(16210,null,'receipt','{"id":"synthetic-private-id","status":"delivered"}','whatsapp','1495328603655136','5550001',now());
    insert into lead_routing.official_meta_interaction values ('comment','private-comment-1',1602,'open',now(),'{"account":"1444015505466912","body":"SYNTHETIC-SECRET"}'),
      ('comment','private-comment-other',1301,'open',now(),'{"account":"1444015505466912"}'),('comment','unbound',null,'open',now(),'{"account":"1444015505466912"}'),
      ('comment','wrong-account',1602,'open',now(),'{"account":"wrong-sender"}');
    insert into lead_routing.marketplace_handover(conversation,state,taken_by)
      select c.id,'staff_active',s.auth_user_id from lead_routing.conversation c join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff) where c.id=1602;
    insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
      select c.id,c.version,c.agency,c.staff,'staff_took_over',s.auth_user_id::text from lead_routing.conversation c join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff) where c.id=1602;`);
  const source=await sql('migrations/20261121214348_official_meta_comments_calls.sql');
  const reader=source.match(/create function public\.official_meta_staff_interactions\(p_agency text\)[\s\S]*?\$\$;/i);
  if(!reader)throw Error('Canonical comment reader absent from checked-in Meta source');
  await db.exec(reader[0]);
  await db.exec(await sql('migrations/'+channelMigration));
}
