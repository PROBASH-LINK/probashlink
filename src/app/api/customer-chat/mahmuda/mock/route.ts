import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError} from '@/lib/security/access';
import {officialMetaMockToken} from '@/lib/lead-routing/official-meta-mock';

const headers={'Cache-Control':'private, no-store'};
const reject=(status:number)=>new Response(null,{status,headers});
const loopback=new Set(['localhost:3000','127.0.0.1:3000']);

async function proxy(request:Request){
  const token=officialMetaMockToken();
  const host=request.headers.get('host');
  if(!token||!host||!loopback.has(host))return reject(404);
  if(request.method==='POST'&&request.headers.get('origin')!=='http://'+host)return reject(403);

  try{
    const {profile}=await requireCompanyAccess('mahmuda',request);
    if(profile.role!=='Staff'||!profile.username)return reject(403);
    const action=new URL(request.url).searchParams.get('action');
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
    return new Response(result.body,{status:result.status,headers:{
      ...headers,'Content-Type':result.headers.get('Content-Type')??'application/json',
    }});
  }catch(error){
    return reject(error instanceof AccessError?error.status:503);
  }
}

export const GET=proxy;
export const POST=proxy;
