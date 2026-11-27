import { isApplicationReference } from '@/lib/marketplace/agency-application';
import { isLocalIntakeRequest, readLocalApplicationStatus, validSubmissionKey } from '@/lib/marketplace/local-partner-intake.mjs';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const reply = (body: object, status: number) => Response.json(body, { status, headers: privateHeaders });
  if (!isLocalIntakeRequest(request, process.env)) return reply({ error: 'LOCAL_INTAKE_UNAVAILABLE' }, 403);
  try {
    const body = await readJson(request, 512);
    if (Object.keys(body).length !== 2 || !isApplicationReference(body.reference) ||
        typeof body.trackingCode !== 'string' || !validSubmissionKey(body.trackingCode))
      return reply({ error: 'INVALID_TRACKING_DETAILS' }, 400);
    const receipt = readLocalApplicationStatus(body.reference, body.trackingCode);
    return receipt ? reply({ receipt }, 200) : reply({ error: 'APPLICATION_NOT_FOUND' }, 404);
  } catch (error) {
    return accessFailure(error);
  }
}
