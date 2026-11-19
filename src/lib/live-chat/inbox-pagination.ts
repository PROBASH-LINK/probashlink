import {draftScopeKey} from './draft-store';

export type InboxQuery={q:string;channel:string;inbox:string;staff:string;stage:string};
export type InboxPage={hasMore:boolean;nextCursor:string|null;total:number;pageSize:number;staffOptions:string[];summary:{unread:number;unassigned:number;followup:number};authorizedTotal:number};
export type InboxActor={username:string;name:string;admin:boolean};
export type InboxPayload<Row>={rows:Row[];selected:Row|null;page:InboxPage;actor:InboxActor;eligible?:unknown[];[key:string]:unknown};
export type InboxState<Row>={key:string;rows:Row[];page:InboxPage|null;payload:InboxPayload<Row>|null;selectedId:string|null;loading:boolean;refreshing:boolean;loadingMore:boolean;error:string|null;accessReset:boolean;change:'reset'|'refresh'|'more'};
export class InboxAccessError extends Error {}
const actorScope=(data:InboxPayload<unknown>)=>JSON.stringify([data.actor.username,data.actor.admin,draftScopeKey(data.draftScope)]);

export function inboxQueryKey(query:InboxQuery){return JSON.stringify([query.q,query.channel,query.inbox,query.staff,query.stage]);}
export function inboxListUrl(query:InboxQuery,options:{cursor?:string|null;conversation?:string|null;deferEligibility?:boolean}={}){
 const params=new URLSearchParams({q:query.q,channel:query.channel,inbox:query.inbox,staff:query.staff,stage:query.stage,limit:'100'});
 if(options.deferEligibility)params.set('eligible','0');
 if(options.cursor)params.set('cursor',options.cursor);
 if(options.conversation)params.set('conversation',options.conversation);
 return `/api/live-chat?${params}`;
}

/** Cursor order is owned by the server. A refreshed duplicate replaces its value, never its position. */
export function mergeInboxRows<Row extends {id:string|null}>(previous:Row[],incoming:Row[]){
 const result=[...previous],positions=new Map(previous.map((row,index)=>[row.id,index]));
 for(const row of incoming){if(!row.id)continue;const index=positions.get(row.id);if(index===undefined){positions.set(row.id,result.length);result.push(row);}else result[index]=row;}
 return result;
}

export function verifyInboxPayload<Row extends {id:string|null}>(value:InboxPayload<Row>,expectedPageSize=100):InboxPayload<Row>{
 const page=value?.page;
 if(!value?.actor||typeof value.actor.username!=='string'||!value.actor.username||typeof value.actor.admin!=='boolean')throw new InboxAccessError('Could not verify chat access. Please refresh.');
 if(!Number.isSafeInteger(expectedPageSize)||expectedPageSize<1||expectedPageSize>100||
  !Array.isArray(value?.rows)||value.rows.length>expectedPageSize||value.rows.some(row=>!row||typeof row.id!=='string')||!page||typeof page.hasMore!=='boolean'||!Number.isSafeInteger(page.total)||page.total<0||page.pageSize!==expectedPageSize||
  !Number.isSafeInteger(page.authorizedTotal)||page.authorizedTotal<page.total||!Array.isArray(page.staffOptions)||page.staffOptions.some(name=>typeof name!=='string')||
  !page.summary||['unread','unassigned','followup'].some(key=>!Number.isSafeInteger(page.summary[key as keyof typeof page.summary])||page.summary[key as keyof typeof page.summary]<0)||
  (page.hasMore?typeof page.nextCursor!=='string'||!page.nextCursor:page.nextCursor!==null)||
  (value.selected!==null&&(!value.selected||typeof value.selected.id!=='string')))throw Error('Could not verify chat results. Please retry.');
 return typeof value.actor.name==='string'?value:{...value,actor:{...value.actor,name:value.actor.username}};
}

/** Read-only coordinator. Abort and generation checks apply even when a transport ignores AbortSignal. */
export function createInboxPagination<Row extends {id:string|null}>(options:{
 read:(query:InboxQuery,cursor:string|null,conversation:string|null,signal:AbortSignal)=>Promise<InboxPayload<Row>>;
 changed:(state:InboxState<Row>)=>void;
}){
 let query:InboxQuery={q:'',channel:'all',inbox:'all',staff:'all',stage:'all'};
 let generation=0,depth=1,controller:AbortController|null=null;
 let state:InboxState<Row>={key:inboxQueryKey(query),rows:[],page:null,payload:null,selectedId:null,loading:true,refreshing:false,loadingMore:false,error:null,accessReset:false,change:'reset'};
 let pending:{mode:'refresh'|'more';selection:string|null;promise:Promise<Row[]|undefined>}|null=null;
 const publish=(next:InboxState<Row>)=>{state=next;options.changed(state);};
 function configure(next:InboxQuery){
  if(inboxQueryKey(next)===state.key)return false;
  generation++;controller?.abort();pending=null;depth=1;query={...next};
  publish({key:inboxQueryKey(query),rows:[],page:null,payload:null,selectedId:null,loading:true,refreshing:false,loadingMore:false,error:null,accessReset:false,change:'reset'});return true;
 }
 function run(mode:'refresh'|'more',selection:string|null):Promise<Row[]|undefined>{
  if(pending?.mode===mode&&pending.selection===selection)return pending.promise;
  if(mode==='more'&&pending)return Promise.resolve(undefined);
  if(mode==='more'&&(!state.page?.hasMore||!state.page.nextCursor))return Promise.resolve(state.rows);
  controller?.abort();const requestController=new AbortController();controller=requestController;
  const revision=++generation,requestQuery={...query},expectedDepth=mode==='more'?1:depth;
  const oldRows=state.rows,oldCursor=state.page?.nextCursor||null,previousScope=state.payload?actorScope(state.payload):null;
  publish({...state,loading:mode==='refresh'&&!state.payload,refreshing:mode==='refresh',loadingMore:mode==='more',error:null});
  const promise=(async()=>{
   try{
    let rows:Row[]=mode==='more'?oldRows:[],cursor=mode==='more'?oldCursor:null;
    let payload:InboxPayload<Row>|null=null,loaded=0;const cursors=new Set<string>();let requestScope:string|null=null;
    for(let index=0;index<expectedDepth;index++){
     const data=verifyInboxPayload(await options.read(requestQuery,cursor,selection,requestController.signal));
     if(revision!==generation||requestController.signal.aborted)return undefined;
     const scope=actorScope(data);
     // Pages from a previous actor or privilege level must never be retained or
     // appended after an authenticated response reveals that access changed.
     if((previousScope!==null&&scope!==previousScope)||(requestScope!==null&&scope!==requestScope))throw new InboxAccessError('Chat access changed. Please refresh to load your current chats.');
     requestScope=scope;
     if(data.selected&&data.selected.id!==selection)throw Error('Could not verify selected conversation. Please retry.');
     rows=mergeInboxRows(rows,data.rows);loaded++;payload=data;
     if(!data.page.hasMore)break;
     if(data.page.nextCursor===cursor||cursors.has(data.page.nextCursor!))throw Error('Could not verify chat pagination. Please retry.');
     cursor=data.page.nextCursor;cursors.add(cursor!);
    }
    if(!payload)return undefined;
    depth=mode==='more'?depth+1:loaded;
    publish({...state,rows,page:payload.page,payload,selectedId:selection,loading:false,refreshing:false,loadingMore:false,error:null,accessReset:false,change:mode});
    return rows;
   }catch(error){
    if(revision!==generation||requestController.signal.aborted)return undefined;
    const accessReset=error instanceof InboxAccessError;
    if(accessReset)depth=1;
    publish({...state,...(accessReset?{rows:[],page:null,payload:null,selectedId:null}:{}),loading:false,refreshing:false,loadingMore:false,accessReset,error:error instanceof Error?error.message:'Could not load chats. Please retry.'});return undefined;
   }
  })();
  pending={mode,selection,promise};
  // A read port may throw before its first await. Clear only after pending is
  // installed, so an immediate failure cannot make every explicit retry reuse it.
  const complete=()=>{if(revision===generation&&pending?.promise===promise)pending=null;};
  void promise.then(complete,complete);return promise;
 }
 return {configure,refresh:(selection:string|null=null)=>run('refresh',selection),more:(selection:string|null=null)=>run('more',selection),snapshot:()=>state,cancel:()=>{generation++;controller?.abort();pending=null;}};
}
