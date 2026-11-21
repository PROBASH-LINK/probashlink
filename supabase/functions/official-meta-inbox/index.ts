import { createOfficialMetaInbox } from './handler.ts';
import { createOfficialInteractionAction } from './interaction-action.ts';
import { createOfficialMetaSender } from './send.ts';

const env = (name:string) => Deno.env.get(name);
const receive = createOfficialMetaInbox(env);
const send = createOfficialMetaSender(env);
const interaction=createOfficialInteractionAction(env);
Deno.serve((request:Request) => {
  const path=new URL(request.url).pathname;
  return path.endsWith('/interaction')?interaction(request):path.endsWith('/dispatch')?send(request):receive(request);
});
