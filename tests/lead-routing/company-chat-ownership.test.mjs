import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const agencies = ['ayman', 'mahmuda', 'srp', 'thawabet'];
const version = '20261120020000_central_chat_lead_ownership.sql';
const file = (folder) => readFile(new URL('../../supabase/' + folder + '/' + version, import.meta.url), 'utf8');
const rollback = await file('rollbacks');
const migration = await file('migrations');
const oldTemplate = rollback.split('$body$')[1];
const execFileAsync = promisify(execFile);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function seed(db) {
  await db.exec(`CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, deleted_at timestamptz, is_anonymous boolean DEFAULT false, ready boolean DEFAULT true);
    CREATE SCHEMA app_private;
    CREATE FUNCTION app_private.employee_account_ready(uuid) RETURNS boolean LANGUAGE sql AS
      'SELECT ready FROM auth.users WHERE id=$1';
    CREATE FUNCTION app_private.staff_assignment_eligible(text,bigint) RETURNS boolean LANGUAGE sql AS 'SELECT true';`);
  for (const agency of agencies) {
    const priv = agency + '_private';
    const ddl = oldTemplate.replaceAll('%1$I',priv).replaceAll('%2$I',agency).replaceAll('%3$L',"'"+agency+"'").replaceAll('%%','%');
    await db.exec(`CREATE SCHEMA ${agency}; CREATE SCHEMA ${priv};
      CREATE TABLE ${agency}.leads (id bigint PRIMARY KEY, assigned_to text);
      CREATE TABLE ${agency}.staff_list (id bigint PRIMARY KEY, username text UNIQUE, on_ad boolean);
      CREATE TABLE ${priv}.memberships (staff_id bigint UNIQUE REFERENCES ${agency}.staff_list, auth_user_id uuid PRIMARY KEY REFERENCES auth.users, active boolean, verified_at timestamptz, verified_by uuid);
      CREATE TABLE ${priv}.conversations (id uuid PRIMARY KEY, lead_id bigint, assigned_staff text, assigned_at timestamptz, assignment_source text, assignment_issue text);
      CREATE TABLE ${priv}.assignment_cursor (singleton boolean PRIMARY KEY CHECK(singleton), last_staff_id bigint);
      CREATE TABLE ${priv}.staff_notifications (user_id uuid, conversation_id uuid, kind text, UNIQUE(user_id,conversation_id,kind));
      INSERT INTO ${priv}.assignment_cursor VALUES (true,NULL);
      CREATE FUNCTION ${priv}.assign_conversation(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $original$${ddl}$original$;
      REVOKE ALL ON FUNCTION ${priv}.assign_conversation(uuid) FROM PUBLIC;`);
    for (let i=1; i<=2; i++) {
      const subject = randomUUID();
      await db.query('INSERT INTO auth.users(id) VALUES ($1)',[subject]);
      await db.query(`INSERT INTO ${agency}.staff_list VALUES ($1,$2,true)`,[i,'fixture-'+i]);
      await db.query(`INSERT INTO ${priv}.memberships VALUES ($1,$2,true,now(),$2)`,[i,subject]);
    }
  }
}

const one = async (db,sql,args=[]) => (await db.query(sql,args)).rows[0];
async function newChat(db, agency, lead) {
  const id = randomUUID();
  await db.query(`INSERT INTO ${agency}_private.conversations(id,lead_id) VALUES ($1,$2)`,[id,lead]);
  return id;
}
const assign = (db,agency,id) => db.query(`SELECT ${agency}_private.assign_conversation($1)`,[id]);
const chat = (db,agency,id) => one(db,`SELECT assigned_staff,assignment_issue,assignment_source FROM ${agency}_private.conversations WHERE id=$1`,[id]);
const fingerprint = db => db.query(`SELECT md5(p.prosrc) AS md5, p.proacl::text AS grants, p.prosecdef AS definer, p.proconfig FROM pg_proc p WHERE p.proname='assign_conversation' ORDER BY p.pronamespace`);

test('central chat allocation keeps each agency, Lead and existing owner bound, retries and rollback preserve state',async()=>{
  const db = new PGlite();
  try {
    await seed(db);
    const before = (await fingerprint(db)).rows;
    await db.exec(migration);
    const after = (await fingerprint(db)).rows;
    assert.deepEqual(after.map(({md5,...contract})=>contract),before.map(({md5,...contract})=>contract));
    await db.exec(migration);
    for (const agency of agencies) {
      await db.exec(`INSERT INTO ${agency}.leads VALUES (1,NULL),(2,'missing'),(3,'fixture-2');`);
      const first=await newChat(db,agency,1), sibling=await newChat(db,agency,1);
      await assign(db,agency,first); await assign(db,agency,first); await assign(db,agency,sibling);
      assert.deepEqual(await chat(db,agency,first),{assigned_staff:'fixture-1',assignment_issue:null,assignment_source:'round_robin'});
      assert.deepEqual(await chat(db,agency,sibling),{assigned_staff:'fixture-1',assignment_issue:null,assignment_source:'existing_lead'});
      assert.equal((await one(db,`SELECT count(*)::int n FROM ${agency}_private.staff_notifications`)).n,1);
      await db.exec(`UPDATE ${agency}.staff_list SET on_ad=false WHERE id=2;`);
      const historical=await newChat(db,agency,3);
      await assign(db,agency,historical);
      assert.equal((await chat(db,agency,historical)).assigned_staff,'fixture-2');
      const orphan=await newChat(db,agency,222), unresolved=await newChat(db,agency,2);
      await assign(db,agency,unresolved); await assign(db,agency,orphan);
      assert.equal((await chat(db,agency,unresolved)).assignment_issue,'STAFF_SETUP_REQUIRED');
      assert.equal((await chat(db,agency,orphan)).assignment_issue,'EXISTING_LEAD_ASSIGNEE_CONFLICT');
      assert.equal((await one(db,`SELECT assigned_to FROM ${agency}.leads WHERE id=2`)).assigned_to,'missing');
      await db.exec(`INSERT INTO ${agency}.staff_list VALUES (8,' FIXTURE-2 ',false);
        UPDATE auth.users SET ready=false WHERE id=(SELECT auth_user_id FROM ${agency}_private.memberships WHERE staff_id=1);`);
      const ambiguous=await newChat(db,agency,3), nobody=await newChat(db,agency,null);
      await assign(db,agency,ambiguous); await assign(db,agency,nobody);
      assert.equal((await chat(db,agency,ambiguous)).assigned_staff,null);
      assert.equal((await chat(db,agency,nobody)).assignment_issue,'NO_ACTIVE_COMPANY_STAFF');
      assert.equal(String((await one(db,`SELECT last_staff_id FROM ${agency}_private.assignment_cursor`)).last_staff_id),'1');
    }
    await db.exec(rollback); await db.exec(rollback);
    assert.deepEqual((await fingerprint(db)).rows,before);
    await db.exec("ALTER FUNCTION ayman_private.assign_conversation(uuid) RENAME TO fixture_changed");
    await assert.rejects(db.exec(migration));
  } finally { await db.close(); }
});

const pgBin = process.env.PROBASH_TEST_PG_BIN;
const pgClientPath = process.env.PROBASH_TEST_PG_CLIENT;
test('distinct native transactions sharing one unassigned Lead serialize and replay one allocation', {skip:!pgBin || !pgClientPath},async()=>{
  const {default:{Client}} = await import(pathToFileURL(pgClientPath).href);
  const root = await mkdtemp(join(tmpdir(),'pl-owner-')), data=join(root,'data'), sock=join(root,'s');
  const password=randomBytes(24).toString('hex'), clients=[];
  const run = (cmd,args) => execFileAsync(join(pgBin,cmd),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
  let started=false;
  const connect = async tag=>{
    const c=new Client({user:'fixture',database:'postgres',password,host:sock,port:34472,application_name:tag});
    await c.connect(); clients.push(c); return c;
  };
  try {
    await mkdir(sock,{mode:0o700});const pw=join(root,'pw');await writeFile(pw,password+'\n',{mode:0o600});
    await run('initdb',['-D',data,'-U','fixture','--no-locale','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);
    await rm(pw);await writeFile(join(data,'postgresql.auto.conf'),"listen_addresses=''\nunix_socket_directories='"+sock+"'\nunix_socket_permissions=0700\nport=34472\nstatement_timeout='15s'\n");
    await run('pg_ctl',['-D',data,'-l',join(root,'postgres.log'),'-w','start']);started=true;
    const admin=await connect('owner-coordinator');
    await seed({exec:s=>admin.query(s),query:(s,args)=>admin.query(s,args)}); await admin.query(migration);
    await admin.query('INSERT INTO thawabet.leads VALUES (1,NULL)');
    const workers=await Promise.all(Array.from({length:8},(_,i)=>connect('owner-worker-'+i)));
    const ids=await Promise.all(workers.map(worker=>newChat(worker,'thawabet',1)));
    await admin.query('BEGIN');await admin.query('SELECT id FROM thawabet.leads WHERE id=1 FOR UPDATE');
    const outcomes=Promise.allSettled(workers.map((worker,i)=>assign(worker,'thawabet',ids[i])));
    try {
      let blocked=0;const deadline=Date.now()+7000;
      while (blocked<workers.length && Date.now()<deadline) {
        await admin.query('SELECT pg_stat_clear_snapshot()');
        blocked=(await one(admin,"SELECT count(*)::int n FROM pg_stat_activity WHERE application_name LIKE 'owner-worker-%' AND wait_event_type='Lock'")).n;
        if (blocked<workers.length) await wait(30);
      }
      assert.equal(blocked,workers.length);
    } finally { await admin.query('COMMIT'); }
    assert.equal((await outcomes).filter(outcome=>outcome.status==='rejected').length,0);
    await Promise.all(workers.map((worker,i)=>assign(worker,'thawabet',ids[i])));
    const stats=await one(admin,`SELECT count(DISTINCT assigned_staff)::int owners,
      count(*) FILTER(WHERE assignment_source='round_robin')::int allocations,
      count(*) FILTER(WHERE assignment_source='existing_lead')::int reused,
      count(*) FILTER(WHERE c.assigned_staff=l.assigned_to)::int consistent
      FROM thawabet_private.conversations c JOIN thawabet.leads l ON l.id=c.lead_id`);
    assert.deepEqual(stats,{owners:1,allocations:1,reused:7,consistent:8});
    assert.equal((await one(admin,'SELECT count(*)::int n FROM thawabet_private.staff_notifications')).n,1);
  } finally {
    await Promise.all(clients.map(c=>c.end()));
    if(started) await run('pg_ctl',['-D',data,'-w','-m','fast','stop']);
    await rm(root,{recursive:true,force:true});
  }
});
