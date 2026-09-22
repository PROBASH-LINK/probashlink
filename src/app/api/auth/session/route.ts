import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth/server";

export const runtime = "nodejs";

export async function GET() {
  const user = await getStaffSession();
  return NextResponse.json(
    user ? { authenticated: true, user } : { authenticated: false },
    {
      status: user ? 200 : 401,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
