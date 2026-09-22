import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { resolvePrivateDocument, type PrivateDocumentKind } from "@/lib/documents/private-access";

export const dynamic = "force-dynamic";

const KINDS = new Set<PrivateDocumentKind>([
  "remote-nid-front",
  "remote-nid-back",
  "interview-payment-proof",
  "money-receipt-slip",
  "passport-scan",
]);

function response(status: number): NextResponse {
  return new NextResponse(null, {
    status,
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getStaffSession();
  if (!session) return response(401);

  const kind = request.nextUrl.searchParams.get("kind") as PrivateDocumentKind | null;
  const idString = request.nextUrl.searchParams.get("id");
  if (!kind || !KINDS.has(kind) || !idString || !/^[1-9]\d{0,14}$/u.test(idString)) return response(400);
  const id = Number(idString);
  if (!Number.isSafeInteger(id)) return response(400);

  try {
    const admin = getSupabaseAdmin();
    const document = await resolvePrivateDocument(admin, session, kind, id);
    if (!document) return response(404);

    const { data, error } = await admin.storage
      .from(document.bucket)
      .createSignedUrl(document.path, 60);
    if (error || !data?.signedUrl) return response(404);

    return NextResponse.redirect(data.signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
  } catch {
    // Missing server credentials and storage errors fail closed.
    return response(503);
  }
}
