import 'server-only';
import { AccessError } from '@/lib/security/access';
import { AiInputError, collections, type Collection } from './schema';
import type { AiContext } from './server';
import { selectedAi } from './selection';
import { googleRequest } from './provider';
import { PUBLIC_AGENT_SYSTEM_INSTRUCTION, isUnsafePublicText, projectPublicKnowledge, projectSharedBusinessKnowledge, type SharedBusinessKnowledge, publicRequestRefusal, readPublicTextResponse } from './public-agent-policy';

type ChatTurn = { role: 'user' | 'ai'; text: string };
type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown>; id?: string }; functionResponse?: { id?: string; name: string; response: { result: unknown } }; [key: string]: unknown };
export function chatInput(body: Record<string, unknown>) {
  if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 4000 || !Array.isArray(body.history) || body.history.length > 16) throw new AiInputError('INVALID_CHAT');
  const history = body.history.map((turn: unknown, index) => {
    if (!turn || typeof turn !== 'object') throw new AiInputError('INVALID_CHAT');
    const row = turn as ChatTurn;
    if (row.role !== (index % 2 === 0 ? 'user' : 'ai') || typeof row.text !== 'string' || !row.text.trim() || row.text.length > 8000) throw new AiInputError('INVALID_CHAT');
    return { role: row.role, text: row.text };
  });
  if (history.length % 2) throw new AiInputError('INVALID_CHAT');
  return { message: body.message.trim(), history };
}
const windows = new Map<string, { start: number; count: number; active: boolean }>();
export function enterPlayground(userId: string) {
  const now = Date.now();
  for (const [key, value] of windows) if (now - value.start > 60_000 && !value.active) windows.delete(key);
  const value = windows.get(userId) || { start: now, count: 0, active: false };
  if (value.active || value.count >= 8 || windows.size >= 100) throw new AccessError(429, 'AI_RATE_LIMITED');
  value.count++; value.active = true; windows.set(userId, value);
  return () => { value.active = false; };
}
export async function generateReply(context: Pick<AiContext, 'db'|'readBusinessKnowledge'>, key: string, model: string, message: string, history: ChatTurn[]) {
  if (model !== 'gpt-6.1-sol' && !/^gemini-[a-zA-Z0-9._-]{1,100}$/.test(model)) throw new AccessError(409, 'AI_MODEL_REQUIRED');
  const refusal = publicRequestRefusal(message);
  if (refusal) return { reply: refusal, sources: [] };
  const systemInstruction = { parts: [{ text: PUBLIC_AGENT_SYSTEM_INSTRUCTION + '\nUse only the three fixed read-only tools for public job, FAQ and company facts. This is an owner preview of current public knowledge. Private owner instructions are unavailable.' }] };
  const contents: { role: 'user' | 'model'; parts: Part[] }[] = history.filter(turn => !isUnsafePublicText(turn.text)).map(turn => ({ role: turn.role === 'user' ? 'user' : 'model', parts: [{ text: turn.text }] }));
  contents.push({ role: 'user', parts: [{ text: message }] });
  const toolResources: Record<string, Collection> = { get_job_list: 'jobs', get_faq: 'faqs', get_company_info: 'info' };
  const tools = [{ functionDeclarations: [
    { name: 'get_job_list', description: 'Read current active jobs, salaries, benefits and processing costs.' },
    { name: 'get_faq', description: 'Read approved answers to frequently asked questions.' },
    { name: 'get_company_info', description: 'Read approved company, office and service information.' },
  ] }];
  const used = new Set<string>();
  let sharedContext:Promise<SharedBusinessKnowledge>|undefined;
  const publishedContext=()=>sharedContext??=(context.readBusinessKnowledge().then(value=>projectSharedBusinessKnowledge(value,'alislah')));
  for (let round = 0; round < 4; round++) {
    const result = await googleRequest(`/models/${model}:generateContent`, key, { systemInstruction, contents, tools, generationConfig: { maxOutputTokens: 1200, temperature: 0.3 } });
    const candidate = result.candidates?.[0];
    const parts: Part[] = candidate?.content?.parts || [];
    if (result.candidates?.length !== 1 || candidate?.finishReason !== 'STOP' || result.promptFeedback?.blockReason || candidate?.safetyRatings?.some((rating: { blocked?: boolean }) => rating.blocked === true) || !parts.length || parts.length > 16) throw new AccessError(502, 'AI_REPLY_REVIEW_REQUIRED');
    const calls = parts.flatMap(part => part.functionCall ? [part.functionCall] : []);
    if (!calls.length) {
      return { reply: readPublicTextResponse(result), sources: [...used] };
    }
    if (parts.some(part => !part || typeof part !== 'object' || !part.functionCall || Object.keys(part).some(key => !['functionCall', 'thoughtSignature'].includes(key)) || Object.keys(part.functionCall).some(key => !['name', 'args', 'id'].includes(key)))) throw new AccessError(502, 'AI_TOOL_DENIED');
    if (calls.length > 3) throw new AccessError(502, 'AI_TOOL_LIMIT');
    contents.push({ role: 'model', parts });
    const responses: Part[] = [];
    for (const call of calls) {
      const resource = toolResources[call.name];
      if (!resource || (call.args && Object.keys(call.args).length)) throw new AccessError(502, 'AI_TOOL_DENIED');
      const config = collections[resource];
      let query = context.db.from(config.table).select(Object.keys(config.fields).join(',')).order('id').limit(200);
      if (resource === 'jobs') query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw new AccessError(503, 'AI_KNOWLEDGE_UNAVAILABLE');
      const section = resource === 'info' ? 'company' : resource;
      if (!['jobs', 'faqs', 'company'].includes(section)) throw new AccessError(502, 'AI_TOOL_DENIED');
      const facts = projectPublicKnowledge({ jobs: [], faqs: [], company: [], [section]: data });
      const rows=facts[section as 'jobs'|'faqs'|'company'];
      // An empty company fact result stays empty; shared learning cannot manufacture approval or facts.
      const shared=rows.length?await publishedContext():undefined;
      const result=shared&&(shared.common.length||shared.company_only.length)?{facts:rows,shared_business_knowledge:shared}:rows;
      used.add(resource);
      responses.push({ functionResponse: { name: call.name, ...(call.id ? {id:call.id} : {}), response: { result } } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  throw new AccessError(502, 'AI_TOOL_LIMIT');
}
export async function runPlayground(context: AiContext, body: Record<string, unknown>) {
  const input = chatInput(body); const release = enterPlayground(context.userId);
  try {
    const ai=await selectedAi(context);
    return await generateReply(context, ai.key, ai.model, input.message, input.history);
  } finally { release(); }
}
