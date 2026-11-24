import { createHash } from 'node:crypto';
import { LegacyDocumentError, legacyFailure, legacyPrivateHeaders, readLegacyFile, readLegacyMultipart } from './legacy-handler';
import { legacyGatewayUrl } from './legacy-reference';
import type { FileKind } from './format';

export interface ProofRequest {
  recordId: number;
  requestId: string;
  expected: string;
  extension: string;
  bytes: number;
  digest: string;
}

type ProofStorage = { name: string; state: 'reserved' | 'committed' };
export interface WithdrawalProofDependencies<Actor> {
  authenticate(request: Request): Promise<Actor>;
  reserve(actor: Actor, input: ProofRequest): Promise<unknown>;
  inspect(content: Uint8Array): Promise<FileKind>;
  upload(name: string, content: Uint8Array, mime: string, request: ProofRequest): Promise<void>;
  commit(actor: Actor, input: ProofRequest): Promise<unknown>;
}

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;

function validateReservation(value: unknown, input: ProofRequest): ProofStorage {
  const row = value as Record<string, unknown> | null;
  const prefix = `sec03/alislah/interview/${input.recordId}/`;
  const suffix = '.' + input.extension;
  if (!row || row.company !== 'alislah' || row.requestId !== input.requestId ||
      row.bucket !== 'payment_proofs' || typeof row.name !== 'string' ||
      !row.name.startsWith(prefix) || !row.name.endsWith(suffix) ||
      !uuid.test(row.name.slice(prefix.length, -suffix.length)) ||
      (row.state !== 'reserved' && row.state !== 'committed')) {
    throw new LegacyDocumentError(503, 'DOCUMENT_RESERVATION_INVALID');
  }
  return { name: row.name, state: row.state };
}

export async function saveWithdrawalProof<A>(request: Request, deps: WithdrawalProofDependencies<A>): Promise<Response> {
  try {
    const actor = await deps.authenticate(request);
    const form = await readLegacyMultipart(request, ['file', 'recordId', 'requestId', 'expected']);
    const recordId = form.get('recordId'), requestId = form.get('requestId'), expected = form.get('expected');
    if (typeof recordId !== 'string' || !/^[1-9]\d{0,15}$/.test(recordId) || !Number.isSafeInteger(Number(recordId)) ||
        typeof requestId !== 'string' || !uuid.test(requestId) || typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) {
      throw new LegacyDocumentError(400, 'INVALID_DOCUMENT');
    }
    const { content, detected } = await readLegacyFile(form.get('file'));
    const actual = await deps.inspect(content);
    if (actual.mime !== detected.mime || actual.extension !== detected.extension) throw new LegacyDocumentError(415, 'DOCUMENT_FORMAT_INVALID');
    const input = { recordId: Number(recordId), requestId: requestId.toLowerCase(), expected, extension: detected.extension,
      bytes: content.byteLength, digest: createHash('sha256').update(content).digest('hex') };
    const entry = validateReservation(await deps.reserve(actor, input), input);
    if (entry.state === 'reserved') {
      await deps.upload(entry.name, content, actual.mime, input);
    }
    const linked = validateReservation(await deps.commit(actor, input), input);
    if (linked.state !== 'committed' || linked.name !== entry.name) throw new LegacyDocumentError(503, 'DOCUMENT_UPLOAD_NOT_CONFIRMED');
    return Response.json({ success: true, url: legacyGatewayUrl({ bucket: 'payment_proofs', name: linked.name }, true) },
      { status: entry.state === 'committed' ? 200 : 201, headers: legacyPrivateHeaders });
  } catch (error) {
    return legacyFailure(error);
  }
}
