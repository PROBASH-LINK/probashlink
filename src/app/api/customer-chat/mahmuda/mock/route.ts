import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError} from '@/lib/security/access';
import {officialMetaMockToken} from '@/lib/lead-routing/official-meta-mock';

const headers={'Cache-Control':'private, no-store'};
const reject=(status:number)=>new Response(null,{status,headers});
const loopback=new Set(['localhost:3000','127.0.0.1:3000']);

// Local mock only: in-memory Staff roster and private 1:1 threads for the customer-chat preview.
// Nothing here reaches the mock server or any database; it resets whenever the dev server restarts.
type MockDirect={sequence_id:number;id:string;sender_user_id:string;sender_name:string;body:string|null;created_at:string;peer:string;kind?:string;media?:Record<string,unknown>|null;location?:Record<string,unknown>|null;bytes?:Uint8Array;mime?:string};
const mockSelf='00000000-0000-4000-8000-00000000a001';
const mockPeers=[
  {user_id:'00000000-0000-4000-8000-00000000b001',name:'MOCK STAFF A',username:'mock.a',role:'staff'},
  {user_id:'00000000-0000-4000-8000-00000000b002',name:'MOCK STAFF B',username:'mock.b',role:'admin'},
  {user_id:'00000000-0000-4000-8000-00000000b003',name:'MOCK STAFF C',username:'mock.c',role:'hr'},
];
const mockDirect:MockDirect[]=[
  {sequence_id:1,id:'00000000-0000-4000-8000-00000000c001',sender_user_id:mockPeers[0].user_id,sender_name:mockPeers[0].name,body:'MOCK · test message',created_at:new Date(Date.now()-3600000).toISOString(),peer:mockPeers[0].user_id},
];
const mockReads=new Map<string,number>();
// Mock outbound media/location rows for the customer thread (dev only, memory only).
type MockOutbound={id:string;thread:string;body:string|null;attachment_type:string|null;received_at:string;delivery_status:string;meta:Record<string,unknown>|null;bytes?:Uint8Array;mime?:string;name?:string};
const mockOutbound:MockOutbound[]=[];
const mockUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function mergeMockOutbound(rows:unknown){
  if(!Array.isArray(rows)||!mockOutbound.length)return rows;
  const byThread=new Map<string,Record<string,unknown>>();
  for(const row of rows as Record<string,unknown>[])if(typeof row?.thread==='string'&&!byThread.has(row.thread))byThread.set(row.thread,row);
  const extra=mockOutbound.filter(item=>byThread.has(item.thread)).map(item=>{const base=byThread.get(item.thread)!;
    return {thread:item.thread,inquiry:base.inquiry,channel:base.channel,topic:base.topic,body:item.body,attachment_type:item.attachment_type,
      received_at:item.received_at,id:item.id,direction:'outbound',delivery_status:item.delivery_status,meta:item.meta};});
  return [...extra,...rows as unknown[]].sort((a,b)=>String((b as {received_at:string}).received_at).localeCompare(String((a as {received_at:string}).received_at)));
}
async function mockOutboundWrite(request:Request,action:string){
  if(action==='media'){
    const form=await request.formData().catch(()=>null);
    const file=form?.get('file');const thread=String(form?.get('thread')??''),key=String(form?.get('key')??''),kind=String(form?.get('kind')??'');
    if(!form||!(file instanceof File)||!mockUuid.test(thread)||!mockUuid.test(key)||!['image','document','audio'].includes(kind)||file.size>4_000_000)return reject(400);
    if(!mockOutbound.some(item=>item.id===key)){
      const duration=form.get('duration')?Number(form.get('duration')):null;
      mockOutbound.push({id:key,thread,body:String(form.get('caption')??'').trim()||null,attachment_type:kind,received_at:new Date().toISOString(),delivery_status:'delivered',
        meta:{mime:file.type,size:file.size,name:file.name,duration:duration&&Number.isFinite(duration)?Math.round(duration):null},bytes:new Uint8Array(await file.arrayBuffer()),mime:file.type,name:file.name});
    }
    return mockJson({ok:true,id:key,kind});
  }
  if(action==='location'){
    const body=await request.json().catch(()=>null) as {thread?:string;key?:string;latitude?:number;longitude?:number;name?:string}|null;
    if(!body||!mockUuid.test(String(body.thread))||!mockUuid.test(String(body.key))||!Number.isFinite(body.latitude)||!Number.isFinite(body.longitude))return reject(400);
    if(!mockOutbound.some(item=>item.id===body.key)){
      const name=typeof body.name==='string'?body.name.trim().slice(0,120):'';
      mockOutbound.push({id:body.key!,thread:body.thread!,body:[name,'https://www.google.com/maps/search/?api=1&query='+body.latitude+','+body.longitude].filter(Boolean).join('\n'),
        attachment_type:'location',received_at:new Date().toISOString(),delivery_status:'delivered',meta:{location:{latitude:body.latitude,longitude:body.longitude,...(name?{name}:{})}}});
    }
    return mockJson({ok:true,id:body.key});
  }
  return null;
}
const mockJson=(value:unknown,status=200)=>Response.json(value,{status,headers});
function mockStaff(request:Request,action:string,staffName:string){
  const url=new URL(request.url);
  const threadOf=(peer:string)=>mockDirect.filter(row=>row.peer===peer).sort((a,b)=>a.sequence_id-b.sequence_id);
  const unreadOf=(peer:string)=>threadOf(peer).filter(row=>row.sender_user_id===peer&&row.sequence_id>(mockReads.get(peer)??0)).length;
  if(request.method==='GET'&&action==='staff'){
    return mockJson({company:'mahmuda',user_id:mockSelf,rows:mockPeers.map(peer=>{const last=threadOf(peer.user_id).at(-1);
      return {...peer,unread:unreadOf(peer.user_id),last_message:last?{sequence_id:last.sequence_id,body:last.body,created_at:last.created_at,mine:last.sender_user_id===mockSelf}:null};})});
  }
  const peerId=request.method==='GET'?url.searchParams.get('peer'):null;
  if(request.method==='GET'&&action==='direct'){
    const peer=mockPeers.find(row=>row.user_id===peerId);
    if(!peer)return reject(400);
    return mockJson({company:'mahmuda',user_id:mockSelf,peer:{user_id:peer.user_id,name:peer.name,role:peer.role},rows:threadOf(peer.user_id).map(({peer:_peer,bytes:_bytes,mime:_mime,...row})=>row),unread:unreadOf(peer.user_id)});
  }
  return null;
}
async function mockStaffWrite(request:Request,action:string,staffName:string){
  if(action==='direct-media'){
    const form=await request.formData().catch(()=>null);
    const file=form?.get('file');const peerId=String(form?.get('peer')??''),requestId=String(form?.get('requestId')??''),kind=String(form?.get('kind')??'');
    const target=mockPeers.find(row=>row.user_id===peerId);
    if(!form||!target||!(file instanceof File)||!mockUuid.test(requestId)||!['image','document','audio'].includes(kind)||file.size>4_000_000)return reject(400);
    const existing=mockDirect.find(row=>row.id===requestId);
    const duration=form.get('duration')?Number(form.get('duration')):null;
    const message=existing??{sequence_id:mockDirect.length+1,id:requestId,sender_user_id:mockSelf,sender_name:staffName,body:String(form.get('caption')??'').trim()||null,created_at:new Date().toISOString(),peer:target.user_id,kind,
      media:{mime:file.type,size:file.size,name:file.name,duration:duration&&Number.isFinite(duration)?Math.round(duration):null},bytes:new Uint8Array(await file.arrayBuffer()),mime:file.type};
    if(!existing)mockDirect.push(message);
    const {peer:_peer,bytes:_bytes,mime:_mime,...row}=message;
    return mockJson({company:'mahmuda',message:row});
  }
  const body=await request.json().catch(()=>null) as {peer?:string;body?:string;requestId?:string;messageId?:string;latitude?:number;longitude?:number;name?:string}|null;
  const peer=mockPeers.find(row=>row.user_id===body?.peer);
  if(!peer)return reject(400);
  if(action==='direct-send'){
    if(typeof body?.body!=='string'||!body.body.trim()||!body.requestId)return reject(400);
    const existing=mockDirect.find(row=>row.id===body.requestId);
    const message=existing??{sequence_id:mockDirect.length+1,id:body.requestId,sender_user_id:mockSelf,sender_name:staffName,body:body.body.trim(),created_at:new Date().toISOString(),peer:peer.user_id};
    if(!existing)mockDirect.push(message);
    const {peer:_peer,...row}=message;
    return mockJson({company:'mahmuda',message:row});
  }
  if(action==='direct-location'){
    const latitude=Number(body?.latitude),longitude=Number(body?.longitude);
    if(!body?.requestId||!Number.isFinite(latitude)||!Number.isFinite(longitude))return reject(400);
    const existing=mockDirect.find(row=>row.id===body.requestId);
    const name=typeof body.name==='string'?body.name.trim().slice(0,120):'';
    const message=existing??{sequence_id:mockDirect.length+1,id:body.requestId,sender_user_id:mockSelf,sender_name:staffName,body:null,created_at:new Date().toISOString(),peer:peer.user_id,kind:'location',location:{latitude,longitude,...(name?{name}:{})}};
    if(!existing)mockDirect.push(message);
    const {peer:_peer,bytes:_bytes,mime:_mime,...row}=message;
    return mockJson({company:'mahmuda',message:row});
  }
  if(action==='direct-read'){
    const target=mockDirect.find(row=>row.id===body?.messageId&&row.peer===peer.user_id);
    if(!target)return reject(400);
    mockReads.set(peer.user_id,Math.max(mockReads.get(peer.user_id)??0,target.sequence_id));
    return mockJson({company:'mahmuda',read:true,last_sequence_id:target.sequence_id});
  }
  return null;
}

async function proxy(request:Request){
  const token=officialMetaMockToken();
  const host=request.headers.get('host');
  if(!token||!host||!loopback.has(host))return reject(404);
  if(request.method==='POST'&&request.headers.get('origin')!=='http://'+host)return reject(403);

  try{
    const {profile}=await requireCompanyAccess('mahmuda',request);
    if(profile.role!=='Staff'||!profile.username)return reject(403);
    const action=new URL(request.url).searchParams.get('action');
    if(action==='staff'||action==='direct'){const local=mockStaff(request,action,profile.name??'STAFF');if(local)return local;}
    if(request.method==='GET'&&action==='direct-file'){
      const item=mockDirect.find(row=>row.id===new URL(request.url).searchParams.get('id'));
      if(!item?.bytes)return reject(404);
      return new Response(new Blob([item.bytes as BlobPart]),{headers:{...headers,'Content-Type':item.mime??'application/octet-stream','Content-Disposition':'inline'}});
    }
    if(request.method==='GET'&&action==='outbound'){
      const item=mockOutbound.find(row=>row.id===new URL(request.url).searchParams.get('id'));
      if(!item?.bytes)return reject(404);
      return new Response(new Blob([item.bytes as BlobPart]),{headers:{...headers,'Content-Type':item.mime??'application/octet-stream','Content-Disposition':'inline'}});
    }
    if(request.method==='POST'&&(action==='media'||action==='location')){
      if(Number(request.headers.get('content-length'))>4_400_000)return reject(413);
      const local=await mockOutboundWrite(request,action);if(local)return local;
    }
    if(request.method==='POST'&&(action==='direct-send'||action==='direct-read'||action==='direct-location'||action==='direct-media')){
      if(Number(request.headers.get('content-length'))>(action==='direct-media'?4_400_000:10000))return reject(413);
      const local=await mockStaffWrite(request,action,profile.name??'STAFF');if(local)return local;
    }
    const path=request.method==='GET' ? (action==='events'?'/events':action==='interactions'?'/interactions':'/')
      : action==='reply'?'/reply':action==='inbound'?'/inbound':action==='interaction'?'/interaction':action==='ring'?'/ring':null;
    if(!path)return reject(404);
    let body:string|undefined;
    if(['/reply','/interaction','/ring'].includes(path)){
      const limit=path==='/reply'?10000:75000;
      if(Number(request.headers.get('content-length'))>limit)return reject(413);
      body=await request.text();
      if(body.length>limit)return reject(413);
    }
    const result=await fetch('http://127.0.0.1:39946'+path,{
      method:request.method,body,cache:'no-store',redirect:'error',signal:request.signal,
      headers:{Authorization:'Bearer '+token},
    });
    if(request.method==='GET'&&path==='/'&&result.ok&&mockOutbound.length){
      const rows=await result.json().catch(()=>null);
      return mockJson(mergeMockOutbound(rows),result.status);
    }
    return new Response(result.body,{status:result.status,headers:{
      ...headers,'Content-Type':result.headers.get('Content-Type')??'application/json',
    }});
  }catch(error){
    return reject(error instanceof AccessError?error.status:503);
  }
}

export const GET=proxy;
export const POST=proxy;
