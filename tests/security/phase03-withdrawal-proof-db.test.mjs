import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const packageFile = name => readFile(new URL('../../supabase/reviewed-auth/phase03-withdrawal-proof/' + name, import.meta.url), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');
const org = '10000000-0000-4000-8000-000000000001';
const other = '20000000-0000-4000-8000-000000000002';
const admin = '30000000-0000-4000-8000-000000000003';
const staff = '40000000-0000-4000-8000-000000000004';
const firstDigest = hash('Synthetic PDF sample');
const legacyRef = 'https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/public/payment_proofs/previous.pdf';
const scalar = async (db, sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];

const schema = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; CREATE SCHEMA app_private; CREATE SCHEMA storage; CREATE SCHEMA legacy_documents_private;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.subject',true),'')::uuid $$;
  CREATE FUNCTION app_private.session_is_active() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.active',true)='yes' $$;
  CREATE FUNCTION app_private.employee_account_ready(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.ready',true)='yes' $$;
  CREATE FUNCTION app_private.workspace_actor() RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object('organization_id',current_setting('fixture.org',true),'role',current_setting('fixture.role',true)) $$;
  CREATE FUNCTION legacy_documents_private.record_allowed(text,text,bigint,boolean) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT $1='alislah' AND $2='interview' AND NOT $4 AND current_setting('fixture.native',true)='yes' $$;
  CREATE TABLE storage.buckets(id text PRIMARY KEY,public boolean NOT NULL);
  CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text NOT NULL,name text NOT NULL,
    metadata jsonb,user_metadata jsonb,archived_at timestamptz,is_delete_marker boolean DEFAULT false,UNIQUE(bucket_id,name));
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE POLICY pl_signed_gateway_payment_proofs ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
    USING (bucket_id <> 'payment_proofs') WITH CHECK (bucket_id <> 'payment_proofs');
  CREATE TABLE app_private.legacy_workspace_scope(organization_id uuid PRIMARY KEY);
  CREATE TABLE public.app_organizations(id uuid PRIMARY KEY,active boolean);
  CREATE TABLE public.app_memberships(organization_id uuid,user_id uuid,active boolean,verified_at timestamptz,portal text,legacy_table text,permissions text[]);
  CREATE TABLE public.app_record_ownership(table_name text,record_id text,organization_id uuid,assigned_user_id uuid,verified_at timestamptz,PRIMARY KEY(table_name,record_id));
  CREATE TABLE public.interview_list(id bigint PRIMARY KEY,result text,payment_proof_url text,amount numeric);
  CREATE TABLE legacy_documents_private.bindings(bucket text,object_name text,company text,record_type text,record_id bigint,source text);
  CREATE TABLE public.fixture_financial_ledger(amount numeric);
  CREATE TABLE app_private.fixture_outbox(id bigint);
  INSERT INTO app_private.legacy_workspace_scope VALUES ('${org}');
  INSERT INTO public.app_organizations VALUES ('${org}',true),('${other}',true);
  INSERT INTO public.app_memberships VALUES ('${org}','${admin}',true,now(),'management','staff_list','{portal.management}'),
    ('${org}','${staff}',true,now(),'management','staff_list','{portal.management}');
  INSERT INTO storage.buckets VALUES ('payment_proofs',false);
  INSERT INTO storage.objects(bucket_id,name) VALUES ('payment_proofs','orphan-A.pdf'),('payment_proofs','orphan-B.pdf'),('payment_proofs','previous.pdf');
  INSERT INTO legacy_documents_private.bindings VALUES ('payment_proofs','orphan-A.pdf','alislah','interview',90001,'historical'),
    ('payment_proofs','orphan-B.pdf','alislah','interview',90002,'historical'),('payment_proofs','previous.pdf','alislah','interview',13,'linked');
  INSERT INTO public.interview_list VALUES (11,'PASSED',NULL,1200),(12,'Commission Cleared',NULL,900),(13,'Commission Cleared','${legacyRef}',800),
    (14,'Pending',NULL,600),(15,'PASSED','https://example.invalid/unknown.pdf',500),(16,'PASSED',NULL,400);
  INSERT INTO public.app_record_ownership SELECT 'interview_list',id::text,'${org}', '${staff}',now() FROM public.interview_list WHERE id<>16;
  INSERT INTO public.fixture_financial_ledger VALUES (1200),(900);
`;
async function signIn(db, role = 'Admin', subject = admin, agency = org) {
  await db.query(`SELECT set_config('fixture.org',$1,false),set_config('fixture.subject',$2,false),set_config('fixture.role',$3,false),
    set_config('fixture.active','yes',false),set_config('fixture.ready','yes',false),set_config('fixture.native','yes',false)`, [agency, subject, role]);
}
function request(id = 11, current = '', digest = firstDigest) {
  return { id, nonce: randomUUID(), org, expected: hash(current), digest, extension: 'pdf', bytes: 20 };
}
const reserve = (db, r) => scalar(db, 'SELECT public.phase03_withdrawal_proof_reserve($1,$2,$3,$4,$5,$6,$7)', [r.org,r.id,r.nonce,r.expected,r.extension,r.bytes,r.digest]);
const commit = (db, r) => scalar(db, 'SELECT public.phase03_withdrawal_proof_commit($1,$2,$3)', [r.org,r.id,r.nonce]);
const access = (db, name) => scalar(db, 'SELECT public.phase03_withdrawal_proof_access($1)', [name]);
const pointer = (db, record) => scalar(db, 'SELECT payment_proof_url FROM public.interview_list WHERE id=$1', [record]);
const put = (db, reserved, r, metadata = {size:r.bytes,mimetype:'application/pdf'}, userMetadata = {phase03_sha256:r.digest,phase03_request_id:r.nonce}) =>
  db.query('INSERT INTO storage.objects(bucket_id,name,metadata,user_metadata) VALUES($1,$2,$3::jsonb,$4::jsonb)', [reserved.bucket,reserved.name,JSON.stringify(metadata),JSON.stringify(userMetadata)]);
const denied = (fn, code = '42501') => assert.rejects(fn, error => error.code === code);
const immutable = db => scalar(db, `SELECT jsonb_build_array(
  (SELECT jsonb_agg(jsonb_build_array(id,result,amount) ORDER BY id) FROM public.interview_list),
  (SELECT jsonb_agg(amount ORDER BY amount) FROM public.fixture_financial_ledger),
  (SELECT count(*) FROM app_private.fixture_outbox),
  (SELECT jsonb_agg(to_jsonb(b) ORDER BY object_name) FROM legacy_documents_private.bindings b),
  (SELECT jsonb_agg(to_jsonb(o) ORDER BY name) FROM storage.objects o WHERE name NOT LIKE 'sec03/%'))`);

test('private withdrawal proof SQL protects the source association, audit history and economic state', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(schema);
  await db.exec(await packageFile('forward.sql'));
  await signIn(db);
  const before = await immutable(db);
  const r = request(), second = request(), cleared = request(12);
  let entry, replacement, old;
  await t.test('restored Admin session reserves a server-generated immutable path and nonce replays safely', async () => {
    entry = await reserve(db,r);
    assert.equal(entry.state,'reserved');
    assert.match(entry.name,/^sec03\/alislah\/interview\/11\/[\da-f-]{36}\.pdf$/);
    assert.deepEqual(await reserve(db,r),entry);
    await denied(() => reserve(db,{...r,bytes:1}), '40001');
    await denied(() => commit(db,r), '55000');
    await denied(() => access(db,entry.name));
    assert.equal(await pointer(db,11),null);
  });
  await t.test('missing or different verified storage metadata never links an object', async () => {
    const bad = request(12), storage = await reserve(db,bad);
    await put(db,storage,bad,{mimetype:'image/jpeg',size:20});
    await denied(() => commit(db,bad),'55000');
    await db.query('UPDATE storage.objects SET metadata=$1,user_metadata=$2 WHERE name=$3', [{mimetype:'application/pdf',size:20},{phase03_request_id:bad.nonce,phase03_sha256:hash('different')},storage.name]);
    await denied(() => commit(db,bad),'55000');
    assert.equal(await pointer(db,12),null);
  });
  await t.test('two file selections from the same original revision can reserve but only one can commit', async () => {
    const competing = await reserve(db,second);
    await put(db,entry,r); await put(db,competing,second);
    assert.deepEqual(await reserve(db,r),entry);
    assert.equal((await commit(db,r)).state,'committed');
    assert.equal((await commit(db,r)).name,entry.name);
    assert.equal((await reserve(db,r)).state,'committed');
    assert.deepEqual(await access(db,entry.name),{company:'alislah',bucket:'payment_proofs',name:entry.name});
    await denied(() => commit(db,second),'40001');
    await denied(() => access(db,competing.name));
    assert.equal(await scalar(db,"SELECT count(*)::int FROM legacy_documents_private.withdrawal_proof_versions WHERE request_id=$1 AND committed_at IS NULL",[second.nonce]),1);
  });
  await t.test('replacement and legacy reference migration preserve both original evidence and committed history', async () => {
    old = await pointer(db,11);
    const replace = request(11,old,hash('new'));
    replacement = await reserve(db,replace); await put(db,replacement,replace); await commit(db,replace);
    assert.equal(await scalar(db,'SELECT previous_name FROM legacy_documents_private.withdrawal_proof_versions WHERE request_id=$1',[replace.nonce]),entry.name);
    await denied(() => access(db,entry.name));
    await denied(() => reserve(db,r),'40001');
    assert.equal((await access(db,replacement.name)).name,replacement.name);
    const historical = request(13,legacyRef);
    const result = await reserve(db,historical); await put(db,result,historical); await commit(db,historical);
    assert.equal(await scalar(db,'SELECT previous_name FROM legacy_documents_private.withdrawal_proof_versions WHERE request_id=$1',[historical.nonce]),'previous.pdf');
    const result2 = await reserve(db,cleared); await put(db,result2,cleared); await commit(db,cleared);
    assert.equal(await scalar(db,'SELECT result FROM public.interview_list WHERE id=12'),'Commission Cleared');
    assert.equal(await scalar(db,'SELECT count(*)::int FROM storage.objects WHERE name=$1',[entry.name]),1);
  });
  await t.test('real-time permission and eligible native record are required at reserve, commit and every read', async () => {
    await denied(() => reserve(db,request(14))); await denied(() => reserve(db,request(16))); await denied(() => reserve(db,request(90001)));
    await denied(() => reserve(db,{...request(),org:other})); await denied(() => reserve(db,request(15,'https://example.invalid/unknown.pdf')),'40001');
    await denied(() => reserve(db,{...request(),bytes:4194305}),'22023'); await denied(() => reserve(db,{...request(),extension:'svg'}),'22023');
    const pending = request(11,await pointer(db,11)), next = await reserve(db,pending);
    await put(db,next,pending);
    await db.query("UPDATE public.app_record_ownership SET verified_at=NULL WHERE record_id='11'");
    await denied(() => commit(db,pending)); await denied(() => access(db,replacement.name));
    await db.query("UPDATE public.app_record_ownership SET verified_at=now() WHERE record_id='11'");
    await signIn(db,'Staff',staff);
    assert.equal((await access(db,replacement.name)).name,replacement.name);
    await denied(() => reserve(db,request()));
    await db.query("UPDATE public.app_record_ownership SET assigned_user_id=NULL WHERE record_id='11'");
    await denied(() => access(db,replacement.name));
    await signIn(db); await db.exec("SET fixture.active='no'");
    await denied(() => access(db,replacement.name)); await denied(() => commit(db,pending));
    await signIn(db); await db.exec("SET fixture.native='no'");
    await denied(() => access(db,replacement.name)); await signIn(db);
    await db.query("UPDATE legacy_documents_private.withdrawal_proof_versions SET reserved_at=now()-interval '16min' WHERE request_id=$1",[pending.nonce]);
    await denied(() => commit(db,pending),'40001');
  });
  await t.test('E stays private, original authority cannot import new keys, and caller grants do not bypass the registry', async () => {
    await denied(() => db.query("INSERT INTO legacy_documents_private.bindings VALUES ('payment_proofs',$1,'alislah','interview',11,'linked')",[replacement.name]),'23514');
    assert.equal(await scalar(db,"SELECT public FROM storage.buckets WHERE id='payment_proofs'"),false);
    await db.exec('SET ROLE authenticated');
    assert.equal((await access(db,replacement.name)).name,replacement.name);
    await denied(() => db.query('SELECT * FROM legacy_documents_private.withdrawal_proof_versions'));
    await db.exec('RESET ROLE; SET ROLE anon');
    await denied(() => access(db,replacement.name));
    await db.exec('RESET ROLE; SET ROLE service_role');
    await denied(() => reserve(db,request()));
    await db.exec('RESET ROLE');
    assert.deepEqual(await immutable(db),before);
  });
  await t.test('targeted rollback closes writer entry points while preserving authorized historical data and the signed reader', async () => {
    const existing = await pointer(db,11);
    await db.exec(await packageFile('rollback.sql'));
    await db.exec('SET ROLE authenticated');
    await denied(() => reserve(db,request(11,existing))); await denied(() => commit(db,cleared));
    assert.equal((await access(db,replacement.name)).name,replacement.name);
    await db.exec('RESET ROLE');
    assert.equal(await pointer(db,11),existing); assert.deepEqual(await immutable(db),before);
  });
});

const pgBin = process.env.PROBASH_TEST_PG_BIN;
const pgDriver = process.env.PROBASH_TEST_PG_CLIENT;
test('independent PostgreSQL sessions cannot commit competing proof revisions or stale authority', {
  skip: !pgBin || !pgDriver ? 'Requires the project disposable native PostgreSQL binaries and client' : false,
}, async t => {
  const { default: { Client } } = await import(pathToFileURL(pgDriver).href);
  const dir = await mkdtemp('/tmp/phase03-proof-');
  const data = join(dir,'data'), socket = join(dir,'socket'), passfile = join(dir,'password');
  const password = randomBytes(24).toString('hex');
  const run = (binary,args) => promisify(execFile)(join(pgBin,binary),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:30000});
  const connections = [];
  let started = false;
  t.after(async () => {
    try {
      await Promise.all(connections.map(c => c.end()));
      if(started) await run('pg_ctl',['-D',data,'-m','fast','-w','stop']);
    } finally { await rm(dir,{recursive:true,force:true}); }
  });
  await mkdir(socket,{mode:0o700}); await writeFile(passfile,password,{mode:0o600});
  await run('initdb',['-D',data,'-U','postgres','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+passfile]);
  await rm(passfile);
  await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34567\nstatement_timeout='10s'\n`);
  await run('pg_ctl',['-D',data,'-l',join(dir,'server.log'),'-w','start']); started=true;
  for(let i=0;i<3;i++){
    const client = new Client({host:socket,port:34567,database:'postgres',user:'postgres',password});
    await client.connect(); connections.push(client);
  }
  const [observer,left,right] = connections;
  await observer.query(schema); await observer.query(await packageFile('forward.sql'));
  await Promise.all([signIn(left),signIn(right)]);
  for(const connection of [left,right]) await connection.query('SET ROLE authenticated');
  const pid = await scalar(right,'SELECT pg_backend_pid()');
  async function confirmWaiting() {
    for(let i=0;i<200;i++){
      if(await scalar(observer,"SELECT coalesce(wait_event_type='Lock',false) FROM pg_stat_activity WHERE pid=$1",[pid])) return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.fail('Expected the second database session to wait for the first');
  }
  const one = request(), two = request();
  const [a,b] = await Promise.all([reserve(left,one),reserve(right,two)]);
  await put(observer,a,one); await put(observer,b,two);
  await left.query('BEGIN'); await commit(left,one);
  const lost = denied(()=>commit(right,two),'40001');
  try { await confirmWaiting(); } finally { await left.query('COMMIT'); }
  await lost;
  assert.equal((await access(right,a.name)).name,a.name);
  const three = request(11,await pointer(observer,11)), c = await reserve(right,three);
  await put(observer,c,three);
  await left.query("RESET ROLE; BEGIN; UPDATE public.app_record_ownership SET verified_at=NULL WHERE record_id='11'");
  const revoked = denied(()=>commit(right,three));
  try { await confirmWaiting(); } finally { await left.query('COMMIT'); }
  await revoked;
  assert.equal(await scalar(observer,'SELECT count(*)::int FROM legacy_documents_private.withdrawal_proof_versions WHERE committed_at IS NOT NULL'),1);
  assert.equal(await pointer(observer,11),'https://probashlink.com/api/legacy-documents?bucket=payment_proofs&name='+encodeURIComponent(a.name));
});
