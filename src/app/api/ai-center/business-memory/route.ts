import { requireAiOwner } from '@/lib/ai-center/server';
import { readBusinessMemory } from '@/lib/ai-center/business-memory';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const context = await requireAiOwner();
    return Response.json({ memory: await readBusinessMemory(context) }, { headers: privateHeaders });
  } catch (error) {
    return accessFailure(error);
  }
}
