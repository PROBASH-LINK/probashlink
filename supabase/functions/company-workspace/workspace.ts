import { workspaceDestination, workspaceTransport, splitWorkspaceAccess, gatewayConfig, handleAssignedDocument } from '../_shared/agency-gateway.ts';
// Assigned document reads use the user's JWT. The service key is used only after the SQL ownership check.


import {handleCompanyOverview} from './handler.ts';
import {handleCompanyChatParity,isChatParityView} from './chat-parity.ts';
import {handleLeadCenter} from './lead-center.ts';
import {handleCustomer} from './customer.ts';
import {handleGroupReactions} from './reactions.ts';
import {handleCompanyGroup} from './group.ts';
import {handleCompanyReadModel} from './read-models.ts';
import {handleCompanyMutation} from './mutations.ts';
import {handleCompanyReport} from './report.ts';
import {handleCompanyResources} from './resources.ts';
// Publishable project identifier; the service credential stays in Edge runtime secrets.
const handleChatParity=(request:Request,config:Parameters<typeof handleCompanyChatParity>[1],transport:typeof fetch=fetch)=>handleCompanyChatParity(request,config,handleCompanyOverview,transport);
export async function workspaceRequest(request: Request, read: (name: string) => string | undefined) {
  const config = workspaceDestination('thawabet', gatewayConfig('thawabet', read, 'sb_publishable_lshmg98FZ_dKO03wquEAjQ_TocDt7fK'), read);
  if (!config) return Response.json({error:'SERVICE_UNAVAILABLE'}, {status:503});
  const denied = await splitWorkspaceAccess('thawabet',request,config);
  if (denied) return denied;
  return (new URL(request.url).searchParams.get('view')==='operations-document'?((r:Request,c:NonNullable<ReturnType<typeof gatewayConfig>>,transport:typeof fetch)=>handleAssignedDocument('thawabet',r,c,transport)):isChatParityView(new URL(request.url).searchParams.get("view")) ? handleChatParity : new URL(request.url).searchParams.get('view')==='lead-center'?handleLeadCenter:['customer','followup','lead-chat'].includes(new URL(request.url).searchParams.get('view')||'')?handleCustomer:new URL(request.url).searchParams.get('view')==='group-reactions'?handleGroupReactions:request.method==='POST'?(new URL(request.url).searchParams.get('view')==='group'?handleCompanyGroup:handleCompanyMutation):new URL(request.url).searchParams.get('report')==='1'?handleCompanyReport:new URL(request.url).searchParams.has('view')?handleCompanyReadModel:handleCompanyResources)(request, config, workspaceTransport(config));
}
