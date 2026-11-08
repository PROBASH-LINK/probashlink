import { requirePermission, requireRecord, accessFailure } from '@/lib/security/access';
// ফাইল পাথ: src/app/api/lead/remote-apply/route.ts
import { NextResponse } from 'next/server';
import { distributeLead } from '@/lib/leadDistribution';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const {supabase} = await requirePermission('leads.create',req);
    const body = await req.json();
    const { name, mobile, city, country, trade, notes } = body;

    if (!name || !mobile) {
      return NextResponse.json(
        { success: false, error: 'Name and mobile number are required.' },
        { status: 400 }
      );
    }

    // 🚀 /apply লজিক অনুযায়ী ডিস্ট্রিবিউট
    const result = await distributeLead({
      name: name.trim(),
      mobile: mobile.trim(),
      city: city ? city.trim() : '',
      targetCountry: country || 'Saudi Arabia',
      trade: trade || 'Remote Visa Application',
      source: 'remote_apply',
      notes: notes || '[Remote Apply Lead]',
    });

    return NextResponse.json({
      success: true,
      message: 'Remote apply lead distributed successfully!',
      data: result,
    });
  } catch (error) {
    return accessFailure(error);
  }
}
