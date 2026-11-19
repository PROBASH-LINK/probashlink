import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createJiti} from 'jiti';

const root = new URL('../../', import.meta.url);
const load = createJiti(import.meta.url);
const {InboxAccessError, createInboxPagination, inboxListUrl} = load(new URL('src/lib/live-chat/inbox-pagination.ts',root).pathname);
const {openCompanyLeadConversation,readCompanyInboxPage} = load(new URL('src/lib/companies/chat-inbox.ts',root).pathname);
const subject = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const org = '00000000-0000-4000-8000-000000000003';
const cursor = JSON.stringify({v:1,at:null,id:subject,ceiling:'2026-11-19T00:00:00Z',key:'1'.repeat(32)});
const code = src=>ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const source = file=>readFileSync(new URL(file,root),'utf8');

test('opening an existing THAWABET lead conversation needs only its authorized GET',async()=>{
 for(const readOnly of [false,true]){
  const requests=[];
  const id=await openCompanyLeadConversation('thawabet',12,readOnly,async(path,options)=>{
   requests.push([path,options.method??'GET']);
   return Response.json({company:'thawabet',conversationId:subject});
  });
  assert.equal(id,subject);
  assert.deepEqual(requests,[['/api/companies/thawabet/lead-chat?id=12','GET']]);
 }
});

test('a denied, unverified or read-only conversation lookup never attempts a write',async()=>{
 for(const [status,payload] of [
  [403,{error:'ACCESS_DENIED'}],[503,{error:'COMPANY_DATA_NOT_CONFIGURED'}],
  [200,{company:'srp',conversationId:subject}],[200,{company:'thawabet',conversationId:'invalid'}],
  [200,{company:'thawabet'}],[200,{company:'thawabet',conversationId:null}],
 ]){
  const methods=[];
  const readOnly=payload.conversationId===null;
  await assert.rejects(openCompanyLeadConversation('thawabet',12,readOnly,async(_path,options)=>{
   methods.push(options.method??'GET');
   return Response.json(payload,{status});
  }));
  assert.deepEqual(methods,['GET']);
 }
});

test('a writable lead without a conversation retains its authorized creation path',async()=>{
 const methods=[];
 const id=await openCompanyLeadConversation('thawabet',12,false,async(_path,options)=>{
  methods.push(options.method??'GET');
  if(options.method==='POST')assert.deepEqual(JSON.parse(options.body),{lead_id:12});
  return Response.json({company:'thawabet',conversationId:options.method==='POST'?subject:null});
 });
 assert.deepEqual(methods,['GET','POST']);
 assert.equal(id,subject);
});

// Capture the actual component read callback. AL's client handles status codes inline,
// while the four other companies inject readCompanyInboxPage through this same callback.
function componentRead() {
  const app = ts.createSourceFile('ChatWorkspace.tsx',source('src/components/live-chat/ChatWorkspace.tsx'),ts.ScriptTarget.ES2022,true,ts.ScriptKind.TSX);
  const matches = [];
  function visit(node) {
    if(ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text==='createInboxPagination') {
      const field = node.arguments[0].properties.find(p=>p.name?.getText(app)==='read');
      if(field && ts.isPropertyAssignment(field)) matches.push(field.initializer.getText(app));
    }
    ts.forEachChild(node,visit);
  }
  visit(app);
  assert.equal(matches.length,1);
  return new vm.Script(code('exports.read='+matches[0]));
}
const readScript = componentRead();

class AccessError extends Error {
  constructor(status,code) {super(code); this.status=status;}
}

function alRoute(respond, currentSubject) {
  const deps = {
    'server-only':{},
    '@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.message},{status:e.status}),
      requirePermission:async permission=>{
        assert.equal(permission,'portal.management');
        const session = {user:{id:currentSubject()}, access_token:'test-user'};
        return {user:session.user,organizationId:org,supabase:{auth:{getSession:async()=>({data:{session}})}}};
      }},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:'http://central.invalid',key:'test-public'})},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false,previewActionAllowed:()=>true},
  };
  function compile(file) {
    const mod={exports:{}};
    vm.runInNewContext(code(source(file)),{module:mod,exports:mod.exports,Request,Response,URL,AbortSignal,process:{env:{}},
      require:n=>{assert.ok(n in deps,n);return deps[n];},
      fetch:async(url,init)=>{
        assert.equal(url,'http://central.invalid/rest/v1/rpc/app_chat_workspace');
        assert.equal(init.headers.Authorization,'Bearer test-user');
        const {p_action,p_data}=JSON.parse(init.body);
        assert.equal(p_action,'list');
        assert.equal(p_data.eligible,false);
        return respond(p_data);
      }});
    return mod.exports;
  }
  deps['@/lib/live-chat/inbox-request']=compile('src/lib/live-chat/inbox-request.ts');
  deps['@/lib/live-chat/server']=compile('src/lib/live-chat/server.ts');
  return compile('src/app/api/live-chat/route.ts').GET;
}

for(const company of ['alislah','srp','thawabet','mahmuda','ayman']) {
  test(company+' client loads two pages, separates empty and failure, clears a denied or changed identity',async()=>{
    let status=200, empty=false, userId=subject, echo=company;
    const username='test-staff';
    const pages=[];
    function response(query) {
      if(status!==200)return Response.json({error:'READ_UNAVAILABLE'},{status});
      const next=Boolean(query.cursor);
      pages.push(next);
      return Response.json({company:echo, actor:{username,name:username,admin:false}, draftScope:{userId,company:echo},
        rows:empty?[]:[{id:next?other:subject,phone_number:'synthetic',is_ai_active:false}],selected:null,
        page:{hasMore:!empty&&!next,nextCursor:empty||next?null:cursor,total:empty?0:2,authorizedTotal:empty?0:2,
          pageSize:100,staffOptions:[],summary:{unread:0,unassigned:0,followup:0}},
        controlsAvailable:false,eligible:[],counts:{unread:0,newLeads:0,overdue:0,groupUnread:0,total:0}});
    }
    const al=company==='alislah', get=al?alRoute(response,()=>userId):null;
    const transport = async(path,init)=>{
      const url=new URL(path,'http://localhost');
      assert.equal(url.pathname,al?'/api/live-chat':'/api/companies/'+company+'/read-model');
      assert.equal(init.cache,'no-store');
      assert.ok(init.signal instanceof AbortSignal);
      if(al)return get(new Request(url,init));
      assert.equal(url.searchParams.get('view'),'chat-inbox');
      return response(Object.fromEntries(url.searchParams));
    };
    const workspace=al?undefined:{readInboxPage:(q,c,s,signal)=>readCompanyInboxPage(company,q,c,s,signal,transport)};
    const context={exports:{},fetch:transport,workspace,inboxListUrl,InboxAccessError,Error};
    readScript.runInNewContext(context);
    const pager=createInboxPagination({read:context.exports.read, changed(){}});
    assert.deepEqual((await pager.refresh()).map(r=>r.id),[subject]);
    assert.deepEqual((await pager.more()).map(r=>r.id),[subject,other]);
    assert.deepEqual(pages,[false,true]);
    empty=true; assert.deepEqual(await pager.refresh(),[]); assert.equal(pager.snapshot().error,null);
    status=503; assert.equal(await pager.refresh(),undefined); assert.ok(pager.snapshot().error);
    empty=false;
    for(const denial of [401,403]) {
      status=200; await pager.refresh(); assert.ok(pager.snapshot().rows.length);
      status=denial; await pager.refresh();
      assert.equal(pager.snapshot().accessReset,true);
      assert.equal(pager.snapshot().payload,null);
      assert.equal(pager.snapshot().rows.length,0);
    }
    status=200; await pager.refresh();
    // AL's real handler binds the draft subject/organization to the verified
    // session. All five now switch subjects while the display identity stays equal.
    userId=other;
    await pager.refresh(); assert.equal(pager.snapshot().accessReset,true);
    assert.equal(pager.snapshot().rows.length,0);
    if(al) {
      const invalid=await get(new Request('http://localhost/api/live-chat?company=thawabet'));
      assert.equal(invalid.status,400);
    } else {
      await pager.refresh(); echo='alislah'; await pager.refresh();
      assert.equal(pager.snapshot().accessReset,true);
      assert.equal(pager.snapshot().payload,null);
    }
  });
}
