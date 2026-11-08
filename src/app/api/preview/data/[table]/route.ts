import { AccessError } from '@/lib/security/access';
import { privateHeaders, readBody } from '@/lib/security/http';
import { PreviewQueryError } from '@/lib/security/preview-data-policy';
import { createPreviewReader, readPreviewChatMessages } from '@/lib/security/preview-reader';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ table: string }> }) {
  try {
    const { table } = await params;
    const response = table === 'whatsapp_messages'
      ? await readPreviewChatMessages(request)
      : await (await createPreviewReader(request))(table, new URL(request.url).searchParams, request.headers, request.method === 'HEAD' ? 'HEAD' : 'GET');
    const outputHeaders = new Headers({ ...privateHeaders, 'Content-Type': 'application/json', 'X-Preview-Data': 'read-only' });
    for (const name of ['content-range', 'range-unit']) if (response.headers.has(name)) outputHeaders.set(name, response.headers.get(name)!);
    if (request.method === 'HEAD') return new Response(null, { status: response.status, headers: outputHeaders });
    // Bound the response; never cache personal or financial data locally.
    const bytes = await readBody(new Request('http://preview.invalid', { method: 'POST', body: response.body,
      headers: response.headers, duplex: 'half' } as RequestInit), 16 * 1024 * 1024);
    return new Response(bytes as BodyInit, { status: response.status, headers: outputHeaders });
  } catch (error) {
    const code = error instanceof AccessError || error instanceof PreviewQueryError ? error.code : 'PREVIEW_DATA_UNAVAILABLE';
    const status = error instanceof AccessError ? error.status : error instanceof PreviewQueryError ? 400 : 503;
    const message = code === 'PREVIEW_TABLE_NOT_AVAILABLE'
      ? 'এই মডিউলের টেবিল বর্তমান ডাটাবেজ সংযোগে পাওয়া যায়নি। তালিকাটি খালি ধরে নেবেন না।'
      : status === 401 ? 'আপনার লগইন সেশন শেষ হয়েছে। আবার লগইন করুন।'
      : status === 403 ? 'এই তথ্য দেখার অনুমতি আপনার অ্যাকাউন্টে নেই। নিজের assigned chat নির্বাচন করুন।'
      : 'ডাটা লোড হয়নি। সংযোগ বা এই মডিউলের query পরীক্ষা করা প্রয়োজন; খালি তালিকাকে প্রকৃত হিসাব ধরে নেবেন না।';
    return Response.json({ code, message, details: null, hint: null }, { status, headers: privateHeaders });
  }
}

export const HEAD = GET;

function readOnly() {
  return Response.json({ code: 'PREVIEW_READ_ONLY', message: 'এই প্রিভিউতে ডাটা পরিবর্তন চালু নেই।', details: null, hint: null },
    { status: 403, headers: privateHeaders });
}
export const POST = readOnly;
export const PUT = readOnly;
export const PATCH = readOnly;
export const DELETE = readOnly;
