import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const migration = readFileSync(new URL('../../supabase/destination-migrations/thawabet/20261119163500_inbox_existing_chat.sql', import.meta.url), 'utf8');
const nativeHash = '075ff33886e811e57f1687bea7204b86';
const first = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
const admin = '00000000-0000-4000-8000-000000000003';
const chat = '10000000-0000-4000-8000-000000000001';

test('THAWABET existing-chat checks membership, lead and conversation ownership in a read-only transaction', async () => {
  const db = new PGlite();
  async function asCaller(query, actor = first, lead = 1, role = 'service_role') {
    await db.exec('begin read only; set local role ' + role);
    try { return (await db.query(query, [actor, lead])).rows[0].result; }
    finally { await db.exec('rollback'); }
  }
  const lookup = (actor, lead, role) => asCaller('select public.thawabet_inbox_existing_chat($1,$2) as result', actor, lead, role);
  async function rejectedMigration(sql, expected) {
    await assert.rejects(db.exec(sql), expected);
    await db.exec('rollback');
  }
  try {
    await db.exec(`
      create role service_role; create role anon; create role authenticated;
      create schema lead_inbox; create schema thawabet; create schema thawabet_private; create schema company_binding_private;
      create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
      insert into lead_inbox.installation values(true,'srp','other');
      create table company_binding_private.member(enabled boolean,subject uuid,company text,project_ref text);
      create table thawabet.leads(id bigint primary key, mobile text, assigned_to text);
      create table thawabet_private.channel_accounts(channel text primary key,account_id text, enabled boolean);
      create table thawabet_private.conversations(id uuid primary key, channel text, account_id text, phone_number text, lead_id bigint, assigned_staff text);
      create table public.fixture_member(actor uuid primary key,username text, is_admin boolean);
      insert into public.fixture_member values ('${first}','staff-a',false),('${second}','staff-b',false),('${admin}','supervisor',true);
      insert into company_binding_private.member select true,actor,'thawabet','yuiwevtkskpnadgxshoz' from public.fixture_member;
      insert into thawabet.leads values (1,'01700-000001','staff-a'),(2,'+8801700000002','staff-b'),(3,'','staff-a');
      insert into thawabet_private.channel_accounts values ('whatsapp','wa-test',true);
      insert into thawabet_private.conversations values ('${chat}','whatsapp','wa-test','8801700000001',1,'staff-a');
      grant usage on schema company_binding_private,thawabet,thawabet_private to service_role;
      grant select on company_binding_private.member,thawabet.leads,thawabet_private.channel_accounts,thawabet_private.conversations to service_role;
    `);
    await rejectedMigration(migration,/THAWABET_DESTINATION_REQUIRED/);
    await db.exec("update lead_inbox.installation set agency='thawabet',project_ref='yuiwevtkskpnadgxshoz'");
    await rejectedMigration(migration,/VERIFIED_INBOX_VISIBILITY_REQUIRED/);
    // Substitute only the private dependency's definition hash in this isolated
    // test. The deployed SQL pins the reviewed native permission function.
    await db.exec(`
      create function thawabet_private.can_staff_record(actor uuid, kind text, resource text) returns boolean
      language sql stable security definer set search_path='' as $$
        select exists(select from public.fixture_member m where m.actor=$1 and (m.is_admin or case $2
          when 'lead' then exists(select from thawabet.leads l where l.id::text=$3 and l.assigned_to=m.username)
          when 'conversation' then exists(select from thawabet_private.conversations c where c.id::text=$3 and c.assigned_staff=m.username
            and (c.lead_id is null or exists(select from thawabet.leads l where l.id=c.lead_id and l.assigned_to=m.username)))
          else false end))
      $$;
      revoke all on function thawabet_private.can_staff_record(uuid,text,text) from public;`);
    const hash = (await db.query("select md5(pg_get_functiondef('thawabet_private.can_staff_record(uuid,text,text)'::regprocedure)) as hash")).rows[0].hash;
    const fixtureMigration = migration.replace(nativeHash, hash);
    assert.notEqual(fixtureMigration,migration);
    await rejectedMigration(fixtureMigration,/VERIFIED_INBOX_VISIBILITY_REQUIRED/);
    await db.exec('grant execute on function thawabet_private.can_staff_record(uuid,text,text) to service_role');
    await rejectedMigration(migration,/VERIFIED_INBOX_VISIBILITY_REQUIRED/);
    await db.exec('revoke select on thawabet_private.conversations from service_role');
    await rejectedMigration(fixtureMigration,/EXISTING_CHAT_READ_ACCESS_REQUIRED/);
    await db.exec('grant select on thawabet_private.conversations to service_role');
    await db.exec(fixtureMigration);
    await db.exec(fixtureMigration);

    const referenceTable = 'thawabet_private.inbox_channel_reference';
    const sourceRef = 'qxuxaymcsrjpzjserwzd';
    const destinationRef = 'yuiwevtkskpnadgxshoz';
    const addReference = (id = 'wa-test', source = sourceRef, destination = destinationRef, digest = null) =>
      db.query(`insert into ${referenceTable}(channel,source_project_ref,destination_project_ref,account_id,reviewed_source_sha256,reviewed_at)
        values ('whatsapp',$1,$2,$3,coalesce($4,encode(sha256(convert_to(jsonb_build_array('thawabet:existing-chat:channel:v1',$3::text)::text,'UTF8')),'hex')),now())`,
      [source,destination,id,digest]);
    // An already-enabled provider account and a matching conversation never seed the read reference.
    await assert.rejects(lookup(first,1),/CHANNEL_NOT_READY/);
    for (const role of ['anon','authenticated','service_role']) {
      await db.exec('set role ' + role);
      try {
        await assert.rejects(addReference(),/permission denied/);
        if (role !== 'service_role') await assert.rejects(db.query('select * from ' + referenceTable),/permission denied/);
      } finally { await db.exec('reset role'); }
    }
    await assert.rejects(addReference('wa-test',sourceRef,'other'),/check constraint/);
    await assert.rejects(addReference('wa-test','other'),/check constraint/);
    await assert.rejects(addReference('   '),/check constraint/);
    await assert.rejects(addReference('wa-test',sourceRef,destinationRef,'incorrect'),/check constraint/);
    await addReference();
    await assert.rejects(addReference(),/duplicate key/);
    await db.exec(fixtureMigration); // An explicit prior review survives a migration retry.
    assert.deepEqual(await lookup(first,1),{company:'thawabet',conversationId:chat});
    assert.deepEqual(await lookup(admin,1),{company:'thawabet',conversationId:chat});
    assert.deepEqual(await lookup(second,2),{company:'thawabet',conversationId:null});
    await assert.rejects(lookup(second,1),/NOT_AUTHORIZED/);
    await assert.rejects(lookup(admin,900),/NOT_AUTHORIZED/);
    await assert.rejects(lookup(first,3),/INVALID_PHONE/);
    for (const role of ['authenticated','anon']) await assert.rejects(lookup(first,1,role),/permission denied/);
    await assert.rejects(db.query('select public.thawabet_inbox_existing_chat($1,1)',[first]),/READ_ONLY_TRANSACTION_REQUIRED/);
    await db.query('update company_binding_private.member set enabled=false where subject=$1',[first]);
    await assert.rejects(lookup(first,1),/NOT_AUTHORIZED/);
    await db.query('update company_binding_private.member set enabled=true where subject=$1',[first]);
    await db.exec('update thawabet_private.channel_accounts set enabled=false');
    assert.deepEqual(await lookup(first,1),{company:'thawabet',conversationId:chat});
    await db.exec("update thawabet_private.channel_accounts set account_id='different',enabled=true");
    await assert.rejects(lookup(first,1),/CHANNEL_NOT_READY/);
    await db.exec("update thawabet_private.channel_accounts set account_id='wa-test'; alter table thawabet_private.channel_accounts drop constraint channel_accounts_pkey");
    await db.exec("insert into thawabet_private.channel_accounts values('whatsapp','wa-test',true)");
    await assert.rejects(lookup(first,1),/CHANNEL_NOT_READY/);
    await db.exec("delete from thawabet_private.channel_accounts");
    assert.deepEqual(await lookup(first,1),{company:'thawabet',conversationId:chat});
    await db.exec('update thawabet_private.conversations set lead_id=null');
    assert.deepEqual(await lookup(first,1),{company:'thawabet',conversationId:chat});
    assert.equal((await db.query('select lead_id from thawabet_private.conversations')).rows[0].lead_id,null);
    await db.exec("update thawabet_private.conversations set assigned_staff=null");
    await assert.rejects(lookup(first,1),/NOT_AUTHORIZED/);
    await db.exec("update thawabet_private.conversations set assigned_staff='staff-b'");
    await assert.rejects(lookup(first,1),/CONVERSATION_CONFLICT/);
    await db.exec("update thawabet_private.conversations set assigned_staff='staff-a',lead_id=2");
    await assert.rejects(lookup(first,1),/CONVERSATION_CONFLICT/);
    await db.exec("update thawabet_private.conversations set lead_id=1, phone_number=null");
    await assert.rejects(lookup(first,1),/CONVERSATION_CONFLICT/);
    await db.exec("update thawabet_private.conversations set phone_number='8801700000009'");
    await assert.rejects(lookup(first,1),/CONVERSATION_CONFLICT/);
    await db.exec("insert into thawabet_private.conversations values ('10000000-0000-4000-8000-000000000002','whatsapp','wa-test','8801700000001',null,'staff-a')");
    await assert.rejects(lookup(first,1),/CONVERSATION_CONFLICT/);
    await db.exec("update thawabet_private.conversations set account_id='other' where lead_id=1; update thawabet_private.conversations set channel='other' where lead_id is null");
    assert.deepEqual(await lookup(first,1),{company:'thawabet',conversationId:null});
    await db.exec('grant update(account_id) on ' + referenceTable + ' to service_role');
    await rejectedMigration(fixtureMigration,/INBOX_CHANNEL_REFERENCE_GRANT_DRIFT/);
  } finally { await db.close(); }
});
