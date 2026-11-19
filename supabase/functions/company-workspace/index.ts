import {workspaceRequest} from './workspace.ts';

Deno.serve(request => workspaceRequest(request, name => Deno.env.get(name)));
