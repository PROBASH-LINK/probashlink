import test from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import ts from 'typescript';
import sharp from 'sharp';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

const require = createRequire(import.meta.url);
class AccessError extends Error {
  constructor(status,code) { super(code); this.status=status; this.code=code; }
}
function load(path,dependencies) {
  const source=readFileSync(new URL('../../src/lib/'+path+'.ts',import.meta.url),'utf8');
  const mod={exports:{}};
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  Function('module','exports','require',js)(mod,mod.exports,name=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name));
  return mod.exports;
}
const mocks={'server-only':{},'@/lib/security/access':{AccessError}};
const task=load('medical/task',{});
const pdf=load('ai-center/teaching-upload-pdf',mocks);
const validation=load('medical/document-validation',{...mocks,'@/lib/ai-center/teaching-upload-pdf':pdf,'./task':task});
const http=load('security/http',{'./access':{AccessError},'./policy':load('security/policy',{})});
const {scanMedicalBytes}=load('medical/private-document-scanner',mocks);
const {handleMedicalDocument,documentConnections}=load('medical/private-document-gateway',
  {...mocks,'@/lib/security/policy':load('security/policy',{}),'@/lib/security/http':http,'./task':task,'./document-validation':validation,'./private-document-scanner':{scanMedicalBytes}});
const fixture=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const denied=error=>error.status===403;
const sendJSON=input=>new Request('http://localhost:3000/api/medical/integration/documents',
  {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});

test('hosted or unconfigured local origins cannot open disposable document integration; absent scanner fails closed', async ()=>{
  assert.throws(()=>documentConnections(new Request('https://probashlink.com/api/medical/integration/documents')), e=>e.status===404);
  const before=process.env.MEDICAL_DISPOSABLE_CLAMSCAN;
  delete process.env.MEDICAL_DISPOSABLE_CLAMSCAN;
  try { await assert.rejects(scanMedicalBytes(new Uint8Array([1])),e=>e.status===503); }
  finally { if(before!==undefined) process.env.MEDICAL_DISPOSABLE_CLAMSCAN=before; }
});

test('official signature controls reject custom-only, missing, stale and untrusted input before invoking scanner',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'pl-test-medical-database-'));
  const ca=fileURLToPath(new URL('../fixtures/medical-clamav-public-test-root.crt',import.meta.url));
  const keys=['MEDICAL_DISPOSABLE_CLAMSCAN','MEDICAL_DISPOSABLE_CLAMAV_DB_DIR','MEDICAL_DISPOSABLE_CLAMAV_CA_FILE'];
  const saved=keys.map(k=>process.env[k]);
  try{
    const binary=join(dir,'verify-arguments');
    // This script checks the argument and archive selection only. Real provider
    // cryptographic verification is covered by the separate native-engine run.
    await writeFile(binary,`#!/bin/sh
set -eu
test "$2" = '--official-db-only=yes' && test "$3" = '--fips-limits' && test "$4" = '--fail-if-cvd-older-than=3' || exit 2
db="\${6#--database=}"
test -f "$db/main.cvd" && test -f "$db/daily.cvd" || exit 2
test -f "$db/main-123.cvd.sign" && test -f "$db/daily-123.cvd.sign" || exit 2
test ! -e "$db/untrusted.ndb"
cat >/dev/null
exit 0
`,{mode:0o700});
    process.env[keys[0]]=binary; process.env[keys[1]]=dir;process.env[keys[2]]=ca;
    await writeFile(join(dir,'untrusted.ndb'),'local signature only');
    const reject=()=>assert.rejects(scanMedicalBytes(Buffer.from('synthetic')),e=>e.status===503);
    await reject();
    const archive=async(name,age)=>writeFile(join(dir,name+'.cvd'),Buffer.from(('ClamAV-VDB:date:123:1:90:unused:sig:builder:'+String(Math.floor(Date.now()/1000)-age)).padEnd(512)+'synthetic'));
    await archive('daily',4*86400);await archive('main',86400);
    await writeFile(join(dir,'daily-123.cvd.sign'),'synthetic');await writeFile(join(dir,'main-123.cvd.sign'),'synthetic');
    await reject();
    await archive('daily',-86400);await reject();
    await archive('daily',120);
    const before=process.env[keys[2]];process.env[keys[2]]=join(dir,'untrusted.ndb');
    await reject();process.env[keys[2]]=before;
    const active=scanMedicalBytes(Buffer.from('synthetic'));
    await assert.rejects(scanMedicalBytes(Buffer.from('second')),e=>e.code==='MEDICAL_SCANNER_BUSY');
    assert.equal(await active,'clean');
    await rm(join(dir,'daily-123.cvd.sign'));await reject();
  }finally{
    for(let i=0;i<keys.length;i++){if(saved[i]===undefined)delete process.env[keys[i]];else process.env[keys[i]]=saved[i];}
    await rm(dir,{recursive:true,force:true});
  }
});

test('Central-compatible private Storage broker and real PostgreSQL authorization', {skip:!medicalPostgresConfigured}, async t=>{
  await withMedicalPostgres(3,async ([db,user,worker])=>{
    for(const file of ['tests/fixtures/medical-gate-b-authority.sql','docs/medical/gate-b-authority.sql','docs/medical/gate-b-storage.sql'])
      await db.query(fixture(file));
    const customer=randomUUID(), partner=randomUUID(), reviewer=randomUUID(), stranger=randomUUID(), foreign=randomUUID();
    const sessions=new Map(), o=randomUUID(), otherOrder=randomUUID(), assignment=randomUUID(), institution=randomUUID();
    for(const actor of [customer,partner,stranger,foreign,reviewer]){
      const sid=randomUUID(); sessions.set(actor,sid);
      await db.query('INSERT INTO auth.users(id,confirmed_at,is_anonymous) VALUES($1,now(),false)',[actor]);
      await db.query('INSERT INTO auth.sessions(id,user_id) VALUES($1,$2)',[sid,actor]);
    }
    for(const [company,subject,order] of [['alislah',customer,o],['srp',foreign,otherOrder]]){
      await db.query('INSERT INTO customer_private.accounts VALUES($1,$2,true)',[subject,company]);
      await db.query("INSERT INTO central_services_private.orders(id,company,cycle,service,is_current) VALUES ($1,$2,1,'medical',true)",[order,company]);
      await db.query('INSERT INTO medical_authority.order_binding(company,order_id,customer,cycle,evidence_id) VALUES($1,$2,$3,1,gen_random_uuid())',[company,order,subject]);
    }
    await db.query("INSERT INTO medical_authority.institution VALUES ('alislah',$1,gen_random_uuid(),NULL)",[institution]);
    await db.query("INSERT INTO medical_authority.partner_member VALUES ('alislah',$1,$2,now()+interval '1 day',NULL,gen_random_uuid())",[institution,partner]);
    await db.query("INSERT INTO medical_authority.assignment VALUES ('alislah',$1,$2,$3,now()+interval '1 day',NULL)",[o,assignment,institution]);
    await db.query("INSERT INTO app_private.fixture_staff VALUES($1,false)",[reviewer]);
    await db.query("INSERT INTO app_private.s11_agency_grants VALUES($1,'alislah','operations_staff','active',NULL)",[reviewer]);
    await db.query("INSERT INTO app_private.s11_role_grants VALUES($1,'operations_staff','active',NULL)",[reviewer]);
    await db.query("INSERT INTO medical_authority.staff_grant VALUES('alislah',$1,'reviewer',gen_random_uuid(),now()+interval '1 day',NULL)",[reviewer]);
    await user.query('SET ROLE authenticated'); await worker.query('SET ROLE service_role');
    async function login(actor) {
      await user.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:actor,role:'authenticated',aal:'aal1',
        session_id:sessions.get(actor),exp:Math.floor(Date.now()/1000)+3600})]);
    }
    // Simulate only the private object transport and scanner verdict. Every RPC
    // executes the unmodified candidate SQL under its intended PostgreSQL role.
    const funcs=new Set(['medical_storage_capture','medical_storage_reserve','medical_storage_screen','medical_storage_finish','medical_storage_release','medical_storage_ticket','medical_storage_open']);
    function client(connection){
      return {async rpc(name,args){
        assert.ok(funcs.has(name));
        try {
          const {rows}=await connection.query('SELECT public.'+name+'('+Object.values(args).map((_,i)=>'$'+(i+1)).join(',')+') AS value',Object.values(args));
          return {data:rows[0].value,error:null};
        }catch(error){return {data:null,error};}
      }};
    }
    const files=new Map();
    const broker={...client(worker),storage:{from(bucket){
      assert.equal(bucket,'medical-collection-private');
      return {async upload(id,bytes,options){
        assert.equal(options.upsert,false);
        if(files.has(id)) return {error:new Error('exists')};
        await db.query('INSERT INTO storage.objects(bucket_id,name) VALUES ($1,$2)',[bucket,id]);
        files.set(id,new Blob([bytes],{type:options.contentType}));return {error:null};
      }, async download(id){return {data:files.get(id),error:files.has(id)?null:new Error('absent')};}};
    }}};
    const clients={caller:client(user),broker};
    const jpg=await sharp({create:{width:280,height:280,channels:3,background:'#bbb'}}).jpeg().toBuffer();
    const webp=await sharp(jpg).webp().toBuffer();
    function upload(k,b,bytes,{key=randomUUID(),source='upload',capture,company='alislah',order=o,scanner=async()=>'clean'}={}){
      const mime=bytes===webp?'image/webp':'image/jpeg';
      const headers={'content-type':mime,'x-medical-size':String(bytes.length),'x-medical-base':String(b),
        'x-medical-slot':k,'x-medical-source':source,'x-medical-order':order,'x-medical-company':company,
        'x-medical-request':key,'x-medical-sha256':createHash('sha256').update(bytes).digest('hex')};
      if(capture)headers['x-medical-capture']=capture;
      return handleMedicalDocument(new Request('http://localhost:3000/api/medical/integration/documents',{method:'PUT',headers,body:bytes}),clients,scanner);
    }
    const post=action=>handleMedicalDocument(sendJSON(action),clients);
    const ticket=(k,rev)=>post({action:'ticket',company:'alislah',orderId:o,slot:k,revision:rev}).then(r=>r.json()).then(r=>r.token);
    const read=token=>post({action:'read',token});
    const release=(slot,revision)=>post({action:'release',company:'alislah',orderId:o,slot,revision});
    async function reviewAndRelease(k,rev){
      await login(reviewer);
      await assert.rejects(release(k,rev),denied);
      await read(await ticket(k,rev));await release(k,rev);
    }
    await t.test('private bucket ceiling and effective restrictive policy survive an ordinary permissive policy',async()=>{
      const {rows}=await db.query("SELECT public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='medical-collection-private'");
      assert.equal(rows[0].public,false);assert.equal(Number(rows[0].file_size_limit),6*1024*1024);assert.ok(rows[0].allowed_mime_types.includes('image/webp'));
      await db.query("GRANT USAGE ON SCHEMA storage TO authenticated; GRANT SELECT,INSERT ON storage.objects TO authenticated; CREATE POLICY fixture_permissive ON storage.objects TO authenticated USING(true) WITH CHECK(true)");
      await assert.rejects(user.query("INSERT INTO storage.objects(bucket_id,name) VALUES('medical-collection-private','direct')"),e=>e.code==='42501');
      await assert.rejects(user.query("SELECT public.medical_storage_screen(gen_random_uuid(),repeat('0',64),'clean')"),e=>e.code==='42501');
    });
    await t.test('authorized partner uploads all three slots, camera token is single use and same request is retry-safe',async()=>{
      await login(partner);
      for(const k of ['passport_scan','passport_size_photo']) assert.equal((await (await upload(k,0,jpg)).json()).revision,1);
      const cap=(await (await post({action:'camera',company:'alislah',orderId:o,base:0})).json()).token;
      const key=randomUUID();
      await upload('guided_camera_photo',0,jpg,{source:'camera',capture:cap,key});
      await upload('guided_camera_photo',0,jpg,{source:'camera',capture:cap,key});
      assert.equal(files.size,3);
      await assert.rejects(upload('guided_camera_photo',1,jpg,{source:'camera',capture:cap}),denied);
      await assert.rejects(upload('passport_scan',1,jpg,{company:'srp',order:otherOrder}),denied);
    });
    await t.test('own customer reads exact bytes once; other identities and replaced revisions fail',async()=>{
      await login(stranger); await assert.rejects(ticket('passport_scan',1),denied);
      await assert.rejects(upload('passport_size_photo',1,jpg),denied);
      await login(foreign); await assert.rejects(ticket('passport_scan',1),denied);
      await login(customer);await assert.rejects(ticket('passport_scan',1),denied);
      await reviewAndRelease('passport_scan',1);
      await reviewAndRelease('passport_size_photo',1);
      await reviewAndRelease('guided_camera_photo',1);
      await login(customer); const initial=await ticket('passport_scan',1);
      const response=await read(initial);assert.match(response.headers.get('cache-control'),/no-store/);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),jpg);
      await assert.rejects(read(initial),denied);
      const old=await ticket('guided_camera_photo',1);
      await login(partner); await upload('guided_camera_photo',1,webp,{source:'gallery'});
      await login(customer); await assert.rejects(read(old),denied);
      await assert.rejects(ticket('guided_camera_photo',2),denied);
      await reviewAndRelease('guided_camera_photo',2);await login(customer);
      assert.deepEqual(Buffer.from(await (await read(await ticket('guided_camera_photo',2))).arrayBuffer()),webp);
    });
    await t.test('loopback HTTP round-trip streams the authorized clean revision and denies handle replay', async()=>{
      // The route exports these exact handlers. The disposable harness supplies
      // the same DB clients and private byte store as the preceding cases.
      await login(customer);
      const handlers=load('../app/api/medical/integration/documents/route', {'@/lib/security/access':{AccessError},
        '@/lib/security/http':http,'@/lib/medical/private-document-gateway':{
          documentConnections:()=>clients,handleMedicalDocument}});
      const server=createServer(async(req,res)=>{
        const chunks=[];for await(const chunk of req)chunks.push(chunk);
        const u='http://'+req.headers.host+req.url;
        const result=await handlers.POST(new Request(u,{method:'POST',headers:req.headers,body:Buffer.concat(chunks)}));
        res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
      });
      server.listen(0,'127.0.0.1');await once(server,'listening');
      try {
        const origin='http://127.0.0.1:'+server.address().port;
        const call=action=>fetch(origin+'/api/medical/integration/documents',{method:'POST',
          headers:{'content-type':'application/json',origin},body:JSON.stringify(action)});
        const {token}=await (await call({action:'ticket',company:'alislah',orderId:o,slot:'guided_camera_photo',revision:2})).json();
        const bytes=await call({action:'read',token});
        assert.equal(bytes.status,200); assert.deepEqual(Buffer.from(await bytes.arrayBuffer()),webp);
        assert.equal((await call({action:'read',token})).status,403);
      } finally {
        server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
      }
    });
    await t.test('scanner outage holds bytes; quarantine denies read, lost upload response retries safely',async()=>{
      await login(partner); const key=randomUUID();
      await assert.rejects(upload('passport_scan',1,jpg,{key,scanner:async()=>{throw new AccessError(503,'scanner offline');}}),e=>e.status===503);
      await login(customer);await assert.rejects(ticket('passport_scan',2),denied);
      await login(partner);
      const result=await upload('passport_scan',1,jpg,{key,scanner:async()=>'quarantined'});
      assert.equal((await result.json()).screening,'quarantined');
      await login(customer);await assert.rejects(ticket('passport_scan',2),denied);
    });
    await t.test('database denies expired or revoked sessions/assignments on redemption, even between byte fetch and redemption',async()=>{
      await login(partner);const token=await ticket('passport_size_photo',1);
      await db.query("UPDATE medical_storage.ticket SET expires=now()-interval '1 second' WHERE id=$1",[token]);
      await assert.rejects(read(token),denied);
      const revoked=await ticket('passport_size_photo',1);
      const swapped={caller:clients.caller,broker:{storage:{from(id){const original=broker.storage.from(id);return {...original,async download(name){
        const bytes=await original.download(name);
        await db.query('UPDATE medical_authority.assignment SET revoked_at=now() WHERE id=$1',[assignment]);return bytes;
      }};}}}};
      await assert.rejects(handleMedicalDocument(sendJSON({action:'read',token:revoked}),swapped),denied);
      await assert.rejects(upload('passport_size_photo',1,jpg),denied);
      await login(customer);const c=await ticket('passport_size_photo',1);
      await db.query('DELETE FROM auth.sessions WHERE id=$1',[sessions.get(customer)]);
      await assert.rejects(read(c),denied);
      const audit=await db.query("SELECT count(*)::int FROM medical_storage.audit WHERE action='read'");
      assert.equal(audit.rows[0].count,7);
      assert.equal((await user.query("SELECT count(*)::int FROM storage.objects WHERE bucket_id='medical-collection-private'")).rows[0].count,0);
    });
  });
});
