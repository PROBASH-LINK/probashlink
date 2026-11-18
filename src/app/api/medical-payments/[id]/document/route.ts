import {AccessError, accessFailure} from '@/lib/security/access';
import {savedMedicalSlip} from '@/lib/medical-payments/slip-artifact';
import {savedMedicalReceipt} from '@/lib/medical-payments/receipt-artifact';
import {isCompanyId} from '@/lib/companies/catalog';
import {privateHeaders} from '@/lib/security/http';
import {medicalPaymentDocumentData, medicalPaymentId, requireMedicalPaymentActor} from '@/lib/medical-payments/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request, context: {params: Promise<{id: string}>}) {
  try {
    const query = new URL(request.url).searchParams;
    const kind = query.get('type'), language = query.get('language') ?? 'bn';
    if (!['slip', 'receipt'].includes(kind ?? '') || !['bn', 'en'].includes(language)) throw new AccessError(400, 'INVALID_DOCUMENT_KIND');
    const id = medicalPaymentId((await context.params).id);
    const actor = await requireMedicalPaymentActor(query.get('company'), request);
    if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
    // Database authorization checks the passenger assignment and the current payment state.
    const documentLanguage=kind==='receipt'?'en':language as 'bn'|'en';
    const data = await medicalPaymentDocumentData(actor, id, kind as 'slip' | 'receipt', documentLanguage);
    let pdf: Buffer;
    if (kind === 'receipt') {
      if (!data.receipt || data.receipt.status !== 'completed') throw new AccessError(409, 'DOCUMENT_NOT_READY');
      pdf = (await savedMedicalReceipt(actor.company,id,'en',async()=>data)).bytes;
    } else {
      if (data.receipt) throw new AccessError(503, 'INVALID_DOCUMENT_RESPONSE');
      pdf = (await savedMedicalSlip(actor.company,id,language as 'bn'|'en',async()=>data)).bytes;
    }
    return new Response(new Uint8Array(pdf), {headers: {...privateHeaders, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="medical-${kind}-${id}-${documentLanguage}.pdf"`}});
  } catch (error) {return accessFailure(error);}
}
