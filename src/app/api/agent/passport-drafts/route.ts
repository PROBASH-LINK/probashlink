import { legacyFailure, legacyPrivateHeaders } from '@/lib/documents/legacy-handler';
import { saveAgentPassportDraft } from '@/lib/documents/legacy-server';

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    await saveAgentPassportDraft(request);
    return Response.json({ success: true }, { status: 201, headers: legacyPrivateHeaders });
  } catch (error) {
    return legacyFailure(error);
  }
}
