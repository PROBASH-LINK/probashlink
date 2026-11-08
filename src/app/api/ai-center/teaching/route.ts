import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { requireAiOwner } from '@/lib/ai-center/server';
import { AiInputError } from '@/lib/ai-center/schema';
import { prepareTeaching, reviewTeaching, saveTeaching, testTeaching, TeachingConflictError } from '@/lib/ai-center/teaching';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const context = await requireAiOwner(request);
    const body = await readJson(request, 80_000);
    const result = body.operation === 'prepare' ? await prepareTeaching(context, body)
      : body.operation === 'review' ? await reviewTeaching(context, body)
      : body.operation === 'test' ? await testTeaching(context, body)
      : body.operation === 'save' ? await saveTeaching(context, body)
      : (() => { throw new AiInputError('TEACHING_INVALID_INPUT'); })();
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof TeachingConflictError) return Response.json({ success: false, error: error.code, ...error.review }, { status: error.status, headers: privateHeaders });
    return accessFailure(error instanceof AiInputError ? new AccessError(400, error.message) : error);
  }
}
