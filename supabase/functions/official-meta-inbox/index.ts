import { createOfficialMetaInbox } from './handler.ts';
import { createOfficialInteractionAction } from './interaction-action.ts';
import { createOfficialMetaSender } from './send.ts';

const env = (name:string) => Deno.env.get(name);
const receive = createOfficialMetaInbox(env);
const send = createOfficialMetaSender(env);
const interaction=createOfficialInteractionAction(env);
Deno.serve(async (request:Request) => {
  const path=new URL(request.url).pathname;
  if(!path.endsWith('/interaction'))return path.endsWith('/dispatch')?send(request):receive(request);

  const origin=request.headers.get('origin');
  const allowedOrigin=env('OFFICIAL_META_STAFF_ORIGIN');
  if(origin && origin!==allowedOrigin)return new Response(null,{status:403});
  if(!origin)return interaction(request);
  const cors={
    'Access-Control-Allow-Origin':origin,
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
    'Vary':'Origin',
  };
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  const result=await interaction(request);
  const headers=new Headers(result.headers);
  for(const [name,value] of Object.entries(cors))headers.set(name,value);
  return new Response(result.body,{status:result.status,headers});
});
