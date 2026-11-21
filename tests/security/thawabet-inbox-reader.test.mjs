import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const migration=readFileSync(new URL('../../supabase/destination-migrations/thawabet/20261119163600_inbox_readonly.sql',import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000117';
const operations=[
  ['company_workspace_overview','uuid'],
  ['company_chat_inbox_page','uuid,jsonb'],
  ['company_chat_snapshot','uuid,uuid,timestamptz,uuid'],
  ['company_chat_receipts','uuid,uuid,uuid[]'],
  ['company_chat_context_extras','uuid,uuid'],
  ['company_lead_inbox','uuid,jsonb'],
  ['thawabet_inbox_existing_chat','uuid,bigint'],
];

test('dedicated THAWABET SQL reader requires target contracts, a live binding and a read-only transaction',async()=>{
  const db=new PGlite();
  const read=(operation,extra={})=>db.query('select public.thawabet_inbox_readonly($1,$2) as result',
    [operation,JSON.stringify({p_auth_user_id:actor,...extra})]);
  async function readTransaction(fn){
    await db.exec('begin read only');
    try{return await fn();}finally{await db.exec('rollback');}
  }
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema lead_inbox; create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
      create schema company_binding_private; create table company_binding_private.member(enabled boolean, subject uuid,company text,project_ref text);
      grant usage on schema company_binding_private to service_role;
      grant select on company_binding_private.member to service_role;
      insert into lead_inbox.installation values(true,'srp','ubeopzisaiymwguqchvm');
      create table public.write_probe(value int); grant insert on public.write_probe to service_role;`);
    await assert.rejects(db.exec(migration),/THAWABET_DESTINATION_REQUIRED/);
    await db.exec("rollback; update lead_inbox.installation set agency='thawabet',project_ref='yuiwevtkskpnadgxshoz'");
    await assert.rejects(db.exec(migration),/INBOX_READER_REQUIRED/);
    await db.exec('rollback');
    for(const [name,types] of operations){
      await db.exec(`create function public.${name}(${types}) returns jsonb language sql stable as
        $$ select jsonb_build_object('reader','${name}','actor',$1) $$;
        revoke all on function public.${name}(${types}) from public;
        grant execute on function public.${name}(${types}) to service_role;`);
    }
    await db.exec('grant execute on function public.company_chat_inbox_page(uuid,jsonb) to authenticated');
    await assert.rejects(db.exec(migration),/INBOX_READER_REQUIRED/);
    await db.exec('rollback; revoke execute on function public.company_chat_inbox_page(uuid,jsonb) from authenticated');
    await db.exec(migration);
    await db.exec(migration);
    await db.exec('create role unexpected_reader; grant execute on function public.thawabet_inbox_readonly(text,jsonb) to unexpected_reader');
    await assert.rejects(db.exec(migration),/INBOX_READ_GRANT_DRIFT/);
    await db.exec('rollback; revoke execute on function public.thawabet_inbox_readonly(text,jsonb) from unexpected_reader');
    await db.exec('set role authenticated');
    await assert.rejects(readTransaction(()=>read('company_lead_inbox')),/permission denied/);
    await db.exec('reset role;set role service_role');
    await assert.rejects(read('company_lead_inbox'),/READ_ONLY_TRANSACTION_REQUIRED/);
    await assert.rejects(readTransaction(()=>read('company_lead_inbox')),/COMPANY_ACCESS_DENIED/);
    await db.exec('reset role');
    await db.query("insert into company_binding_private.member values(true,$1,'thawabet','yuiwevtkskpnadgxshoz')",[actor]);
    await db.exec('set role service_role');
    for(const [name] of operations){
      const op=name==='thawabet_inbox_existing_chat'?'company_lead_conversation':name;
      const result=await readTransaction(()=>read(op,{p_conversation_id:actor,p_ids:[actor],p_lead_id:1,p_create:false}));
      assert.deepEqual(result.rows[0].result,{reader:name,actor});
    }
    for(const args of [{p_create:true},{p_create:'false'},{}]){
      await assert.rejects(readTransaction(()=>read('company_lead_conversation',args)),/READ_ONLY_LOOKUP_REQUIRED/);
    }
    await assert.rejects(readTransaction(()=>read('company_customer_update')),/INVALID_READ_OPERATION/);
    await db.exec(`reset role; create or replace function public.company_chat_inbox_page(uuid,jsonb)
      returns jsonb language plpgsql volatile as $$ begin insert into public.write_probe values(1); return '{}'::jsonb; end $$;
      set role service_role;`);
    await assert.rejects(readTransaction(()=>read('company_chat_inbox_page')),/read.only/i);
    await db.exec('reset role; update company_binding_private.member set enabled=false; set role service_role');
    await assert.rejects(readTransaction(()=>read('company_lead_inbox')),/COMPANY_ACCESS_DENIED/);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as total from public.write_probe')).rows[0].total,0);
  }finally{await db.close();}
});
