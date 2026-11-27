import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson } from '@/lib/security/http';
import { workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { createServerSupabase } from '@/utils/supabase/server';
import { responsesRequest } from '@/lib/ai-center/openai-wire';

export const dynamic = 'force-dynamic';
const handoff = () => Response.json({state:'handoff'},{headers:privateHeaders});
const safeCode = (v:unknown) => typeof v==='string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) && v.length<=80;
export async function POST(request:Request,{params}:{params:Promise<{company:string}>}) {
  if (!centralCommunicationEnabled() || process.env.PROBASHLINK_CENTRAL_AI_MODE!=='draft')
    return new Response(null,{status:404,headers:privateHeaders});
  try {
    if (!workspaceSameOrigin(request,process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
    const {company} = await params;
    const input = await readJson(request,256);
    if (!safeCode(company) || Object.keys(input).some(key=>key!=='id' && key!=='version') ||
        typeof input.id!=='string' || !/^[1-9][0-9]{0,17}$/.test(input.id) ||
        ('version' in input && (typeof input.version!=='string' || !/^\d{1,19}$/.test(input.version))))
      throw new AccessError(400,'INVALID_INQUIRY');
    const config = await authConfiguration();
    if (config.preview || config.url!==ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const db=await createServerSupabase();
    const actor=await db.auth.getUser();
    if (actor.error || !actor.data.user) throw new AccessError(401,'SIGN_IN_REQUIRED');
    async function context() {
      const {data,error}=await db.rpc('app_marketplace_ai_context',{p_agency:company,p_id:input.id});
      if (error) throw new AccessError(error.code==='42501'?403:503,'INQUIRY_CONTEXT_UNAVAILABLE');
      if (data?.state!=='assist' || data.agency!==company || !safeCode(data.country) || !safeCode(data.work) ||
          !safeCode(data.service) || typeof data.version!=='string' || !/^\d{1,19}$/.test(data.version)) return null;
      return {agency:company,country:data.country,work:data.work,service:data.service,version:data.version};
    }
    const current=await context();
    if (!current || (input.version!==undefined && current.version!==input.version) || !process.env.OPENAI_API_KEY) return handoff();
    const {country,work,service}=current;
    // This centrally managed assistant receives only catalog codes. Staff review every draft.
    // No transcript, customer locator, document, finance data, tool or dispatch capability is supplied.
    const result=await responsesRequest(process.env.OPENAI_API_KEY,{
      systemInstruction:{parts:[{text:'Write a brief Bengali acknowledgement for a PROBASH LINK staff member to review. Use only the supplied service context. Ask one clarifying question. Do not claim current vacancy, cost, salary, licence validity or approval. Do not promise or take an action.'}]},
      contents:[{role:'user',parts:[{text:JSON.stringify({country,work,service})}]}],
      generationConfig:{maxOutputTokens:300},
    });
    const draft=result.candidates[0]?.content.parts.map(part=>part.text).join(' ').trim();
    if (!draft || draft.length>1900) return handoff();
    if (JSON.stringify(await context())!==JSON.stringify(current)) return handoff();
    return Response.json({state:'draft',draft},{headers:privateHeaders});
  } catch (error) {
    if (error instanceof AccessError) return accessFailure(error);
    return handoff();
  }
}
