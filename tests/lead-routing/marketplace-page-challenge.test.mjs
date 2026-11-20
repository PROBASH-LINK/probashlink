import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';
import {PGlite} from '@electric-sql/pglite';

const page='1444015505466912';
const load=file=>readFile(new URL('../../'+file,import.meta.url),'utf8');
const val=async(db,q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];

test('a simulated dedicated challenge on an inactive Page records evidence, preserves ACLs, and safely rolls back',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema lead_routing;
      create table lead_routing.marketplace_page(singleton boolean primary key,page_id text unique,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
      insert into lead_routing.marketplace_page values(true,'${page}',false,null,null);
      create function public.app_marketplace_page_verify(p_page text) returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
      begin update marketplace_page set verified_at=now(),webhook_verified_at=now() where page_id=p_page and enabled;return found;end $$;
      revoke all on function public.app_marketplace_page_verify(text) from public,anon,authenticated;
      grant execute on function public.app_marketplace_page_verify(text) to service_role;`);
    const grants=()=>db.query(`select r,has_function_privilege(r,'public.app_marketplace_page_verify(text)','execute') as allowed
      from unnest(array['anon','authenticated','service_role']) r order by r`).then(res=>res.rows);
    const before=await grants();
    const migrated=await load('supabase/migrations/20261120010100_marketplace_page_challenge.sql');
    await db.exec(migrated);assert.deepEqual(await grants(),before);
    await db.exec('set role service_role');
    assert.equal(await val(db,'select public.app_marketplace_page_verify($1)',['000000']),false);
    const env={SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',
      PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET:'fixture-signing',PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN:'fixture-verify-token',
      PROBASHLINK_MARKETPLACE_PAGE_TOKEN:'fixture-page'};
    let identity=page;
    const handler=createMarketplaceChannel(k=>env[k],()=>{},async(url,init)=>{
      if(new URL(url).hostname==='graph.facebook.com')return Response.json({id:identity});
      assert.ok(url.endsWith('/rpc/app_marketplace_page_verify'));
      return Response.json(await val(db,'select public.app_marketplace_page_verify($1)',[JSON.parse(init.body).p_page]));
    });
    const challenge=(token='fixture-verify-token')=>handler(new Request('https://fixture.invalid/page?hub.mode=subscribe&hub.challenge=190222&hub.verify_token='+token));
    assert.equal((await challenge('invalid')).status,403);
    identity='000000';assert.equal((await challenge()).status,503);
    await db.exec('reset role');
    assert.equal(await val(db,'select verified_at is null from lead_routing.marketplace_page'),true);
    identity=page;assert.equal(await (await challenge()).text(),'190222');
    assert.deepEqual((await db.query(`select enabled,verified_at is not null as seen,webhook_verified_at=verified_at as same from lead_routing.marketplace_page`)).rows,
      [{enabled:false,seen:true,same:true}]);
    const rollback=await load('supabase/rollbacks/20261120010100_marketplace_page_challenge.sql');
    await db.exec('update lead_routing.marketplace_page set enabled=true');
    await assert.rejects(db.exec(rollback),/Page state has changed/);
    await db.exec('rollback;update lead_routing.marketplace_page set enabled=false;');
    await db.exec(rollback);
    assert.equal(await val(db,'select public.app_marketplace_page_verify($1)',[page]),false);
    assert.equal(await val(db,'select verified_at is null and webhook_verified_at is null from lead_routing.marketplace_page'),true);
    assert.deepEqual(await grants(),before);
  }finally{await db.close();}
});
