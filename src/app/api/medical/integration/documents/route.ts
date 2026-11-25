import { AccessError } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { documentConnections, handleMedicalDocument } from '@/lib/medical/private-document-gateway';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function documents(request: Request) {
  try {
    return await handleMedicalDocument(request, documentConnections(request));
  } catch (error) {
    const known = error instanceof AccessError;
    const headers = new Headers(privateHeaders);
    if (known && error.code === 'MEDICAL_SCANNER_BUSY') headers.set('Retry-After','6');
    return Response.json({error: known ? error.code : 'MEDICAL_DOCUMENT_UNAVAILABLE'},
      {status: known ? error.status : 503, headers});
  }
}

export { documents as POST, documents as PUT };
