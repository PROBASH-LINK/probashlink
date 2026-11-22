import { countries, works } from '@/components/market/catalog';
import { parsePartnerApplication } from '@/lib/marketplace/agency-application';
import { DuplicateApplication, InvalidApplicationField, isLocalIntakeRequest, saveLocalApplication, SubmissionConflict, validSubmissionKey } from '@/lib/marketplace/local-partner-intake.mjs';
import { AccessError } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
const ids = { countries: countries.map(item => item.id), works: works.map(item => item.id) };

export async function POST(request: Request) {
  const reply = (body: object, status: number) => Response.json(body, { status, headers: privateHeaders });
  if (!isLocalIntakeRequest(request, process.env)) return reply({ error: 'LOCAL_INTAKE_UNAVAILABLE' }, 403);
  const key = request.headers.get('idempotency-key');
  if (!key || !validSubmissionKey(key)) return reply({ error: 'INVALID_SUBMISSION_KEY' }, 400);
  try {
    const parsed = parsePartnerApplication(await readJson(request, 16_384), ids);
    if ('field' in parsed) return reply({ error: 'INVALID_APPLICATION', field: parsed.field }, 422);
    const { receipt, created } = saveLocalApplication(key, parsed.application);
    return reply({ receipt }, created ? 201 : 200);
  } catch (error) {
    if (error instanceof AccessError) return reply({ error: error.code }, error.status);
    if (error instanceof InvalidApplicationField) return reply({ error: error.message, field: error.field }, 422);
    if (error instanceof SubmissionConflict) return reply({ error: 'SUBMISSION_KEY_CONFLICT' }, 409);
    if (error instanceof DuplicateApplication) return reply({ error: 'DUPLICATE_APPLICATION' }, 409);
    return reply({ error: 'LOCAL_STORAGE_UNAVAILABLE' }, 503);
  }
}
