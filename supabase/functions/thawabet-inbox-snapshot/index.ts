import {readThawabetSnapshot} from './handler.ts';

Deno.serve((request: Request) => readThawabetSnapshot(request, key => Deno.env.get(key)));
