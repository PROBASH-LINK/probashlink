import assert from "node:assert/strict";
import test from "node:test";
import {destinationRuntimeKey,signedStorageObject,storageObjectPath,splitWorkspaceAccess,workspaceDestination,workspaceTransport} from "../../supabase/functions/_shared/agency-gateway.ts";

import {handleCompanyResources} from "../../supabase/functions/company-workspace/resources.ts";

const central="https://qxuxaymcsrjpzjserwzd.supabase.co";
const refs={srp:"ubeopzisaiymwguqchvm",thawabet:"yuiwevtkskpnadgxshoz",mahmuda:"pkvklrqjievifymscozs",ayman:"xwrkcgiqbeksczvwqgux"};
const original={centralUrl:central,databaseUrl:central,centralPublicKey:"test-auth",destinationPublicKey:"test-central-public",serviceKey:"test-central-service",allowWrites:true,allowInternalReactions:false};
const sub="10eb5fd8-1111-4000-8000-123456789abc", org="20eb5fd8-1111-4000-8000-123456789abc";
const req=new Request("http://localhost/?view=lead-inbox",{headers:{authorization:"Bearer test-session"}});

for(const [company, ref] of Object.entries(refs)) {
  const prefix=company.toUpperCase();
  const setup=(_mode="destination")=>({
    [prefix+"_WORKSPACE_DATA_MODE"]:_mode,
    [prefix+"_DATA_URL"]:"https://"+ref+".supabase.co",
    [prefix+"_DATA_PUBLIC_KEY"]:"test-target-public",
    [prefix+"_DATA_SERVICE_ROLE_KEY"]:"test-target-role",
  });
  const configure=env=>workspaceDestination(company,original,k=>env[k]);
  test(company+" central gateway pins the destination; partial settings fail before transport",()=>{
    const values=setup();
    assert.equal(configure({}),original);
    for(const k of Object.keys(values)){
      const partial={...values};delete partial[k];assert.equal(configure(partial),null);
    }
    for(const [key,v] of [["DATA_URL",central],["DATA_URL","https://invalid.example"],["DATA_PUBLIC_KEY",original.centralPublicKey],["DATA_SERVICE_ROLE_KEY",original.serviceKey],["WORKSPACE_DATA_MODE",""]])
      assert.equal(configure({...values,[prefix+"_"+key]:v}),null);
    assert.equal(configure(values).databaseUrl,values[prefix+"_DATA_URL"]);
    assert.equal(configure(values).allowWrites,false);
  });
  test(company+" central subject and both company grants must agree before any privileged data RPC",async()=>{
    const cfg=configure(setup());
    const member={company,role:"staff",id:15,name:"Fixture",username:"fixture-staff"};
    const delegate={...member,role:"owner",master:true,identityScope:"management",authUserId:sub,organizationId:org,staffId:8};
    for(const [source,destination,expected] of [
      [member,member,null],[{...member,id:"15"},{...member,id:"15"},null],[{...member,role:"owner",id:company+"-owner"},{...member,role:"owner",id:company+"-owner"},null],[{...member,role:"admin"},{...member,role:"admin"},null],
      [member,{...member,id:16},403],[member,{...member,username:"other"},403],[member,{...member,name:"Other Staff"},403],[{...member,username:null},member,403],[member,{...member,role:"admin"},403],[member,{...member,company:"invalid"},403],
      [member,null,403],[null,member,403],[null,null,403],[delegate,{...delegate,authUserId:"another"},403],
      [delegate,delegate,null],
    ]){
      const calls=[];
      const transport=async(url,opts)=>{
        const {origin,pathname}=new URL(url); calls.push(origin);
        assert.equal(opts.headers.Authorization,"Bearer test-session");
        assert.equal(opts.headers.apikey,origin===central?cfg.centralPublicKey:cfg.destinationPublicKey);
        if(origin===central && pathname==="/auth/v1/user")return Response.json({id:sub,email_confirmed_at:"verified"});
        if (pathname.endsWith('/company_business_binding')) {
          assert.equal(origin,cfg.databaseUrl);
          return Response.json({subject:sub,company,project_ref:ref,identity_scope:source.master?'management':'company',
            company_role:source.role,central_staff:String(source.staffId??source.id),target_staff:String(destination.staffId??destination.id),
            central_org:source.organizationId??null,target_org:destination.organizationId??null});
        }
        const record=origin===central?source:destination;
        if(pathname.endsWith("/app_my_"+company+"_access"))return Response.json(record?.master?null:record);
        assert.equal(pathname,"/rest/v1/rpc/app_master_company_access");
        return record?.master?Response.json(record):new Response(null,{status:403});
      };
      const denial=await splitWorkspaceAccess(company,req,cfg,transport);
      assert.equal(denial?.status??null,expected);
      if(!source)assert.ok(!calls.includes(cfg.databaseUrl));
    }
    const rejectTransport=()=>{throw Error("unexpected transport");};
    assert.equal((await splitWorkspaceAccess(company,new Request(req,{method:"POST"}),cfg,rejectTransport)).status,403);
    assert.equal((await splitWorkspaceAccess(company,new Request(req.url),cfg,rejectTransport)).status,401);
  });
}

test("operations media uses the exact authorized Storage key, including Unicode",()=>{
  const path="/object/sign/srp-operations/"+storageObjectPath("2026/রসিদ ১.pdf");
  assert.equal(signedStorageObject(central,path+"?token=fixture",path),central+"/storage/v1"+path+"?token=fixture");
  assert.throws(()=>signedStorageObject(central,path+"2?token=fixture",path));
  assert.throws(()=>signedStorageObject(central,path,path));
});

test("THAWABET split direct table reads always use the caller token and destination RLS",async()=>{
  const cfg={...original,databaseUrl:"https://"+refs.thawabet+".supabase.co",destinationPublicKey:"test-target-public"};
  const calls=[];
  const transport=async(url,init)=>{
    const {pathname,searchParams}=new URL(url);
    if(pathname==="/auth/v1/user")return Response.json({id:sub,email_confirmed_at:"verified"});
    if(pathname.endsWith("/app_my_thawabet_access"))return Response.json({company:"thawabet",role:"staff",id:15,username:"fixture-user",name:"Fixture"});
    if(pathname.endsWith("/company_workspace_overview"))return Response.json({company:"thawabet",role:"staff",leads:0,newLeads:0});
    calls.push(pathname);
    assert.equal(new URL(url).origin,cfg.databaseUrl);
    assert.equal(searchParams.get("assigned_to"),"eq.fixture-user");
    assert.equal(init.headers["Accept-Profile"],"thawabet");
    assert.equal(init.headers.apikey,cfg.destinationPublicKey);
    assert.equal(init.headers.Authorization,"Bearer test-session");
    return Response.json([],{headers:{"Content-Range":"*/0"}});
  };
  const result=await handleCompanyResources(new Request("http://localhost/?module=leads",{headers:req.headers}),cfg,transport);
  assert.equal(result.status,200);
  assert.deepEqual(calls,["/rest/v1/leads"]);
});

test("split gateway pins privileged transport and forwards opaque keys only in apikey",async()=>{
  const cfg={...original,databaseUrl:"https://"+refs.srp+".supabase.co"};
  for(const serviceKey of ["test.legacy.jwt","sb_secret_offline_fixture"]){
    const spy=async(url,init)=>{
      assert.equal(init.headers.get("apikey"),serviceKey);
      assert.equal(init.headers.get("authorization"),serviceKey.startsWith("sb_secret_")?null:"Bearer "+serviceKey);
      assert.equal(init.redirect,"error");
      return Response.json(null);
    };
    const scoped=workspaceTransport({...cfg,serviceKey},spy);
    const init={headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}};
    await scoped(cfg.databaseUrl+"/rest/v1/rpc/fixture",init);
    assert.throws(()=>scoped(central+"/rest/v1/rpc/fixture",init),/DESTINATION_MISMATCH/);
  }
});

test('destination Edge runtime accepts only the correctly typed default key from Supabase key dictionaries',()=>{
  const env={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'}),SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:'sb_publishable_fixture'}),SUPABASE_SERVICE_ROLE_KEY:'legacy'};
  const read=k=>env[k];
  assert.equal(destinationRuntimeKey(read,'public'),'sb_publishable_fixture');
  assert.equal(destinationRuntimeKey(read,'secret'),'sb_secret_fixture');
  for (const wrong of ['{', '{}', JSON.stringify({default:'sb_publishable_fixture'})]) {
    env.SUPABASE_SECRET_KEYS=wrong;
    assert.equal(destinationRuntimeKey(read,'secret'),'');
  }
});
