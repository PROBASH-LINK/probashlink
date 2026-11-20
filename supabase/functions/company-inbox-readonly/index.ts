import {handleThawabetInboxRead} from './handler.ts';

Deno.serve((request: Request) => handleThawabetInboxRead(request, name => Deno.env.get(name)));
