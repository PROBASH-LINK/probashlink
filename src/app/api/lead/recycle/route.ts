import { requirePermission, requireRecord, accessFailure } from '@/lib/security/access';
// ফাইল পাথ: src/app/api/lead/recycle/route.ts
import { NextResponse } from 'next/server';
import { distributeLead } from '@/lib/leadDistribution';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const {supabase} = await requirePermission('leads.reassign',req);
    const body = await req.json();
    const { lead_id, name, mobile, city, targetCountry } = body;

    let leadName = name;
    let leadMobile = mobile;
    let leadCity = city;
    let leadCountry = targetCountry;

    // যদি বিদ্যমান কোনো পুরনো লিডের ID পাঠানো হয়
    if (lead_id) {
      await requireRecord('leads.reassign','leads',String(lead_id),req);
      const { data: oldLead, error } = await supabase
        .from('leads')
        .select('*')
        .eq('id', lead_id)
        .single();

      if (error || !oldLead) {
        return NextResponse.json({ success: false, error: 'Old lead not found' }, { status: 404 });
      }

      leadName = oldLead.name;
      leadMobile = oldLead.mobile;
      leadCity = oldLead.city;
      leadCountry = oldLead.target_country || oldLead.country;
    }

    if (!leadMobile || !leadName) {
      return NextResponse.json({ success: false, error: 'Name and Mobile are required' }, { status: 400 });
    }

    // 🚀 /apply লজিক অনুযায়ী ডিস্ট্রিবিউট
    const result = await distributeLead({
      name: leadName,
      mobile: leadMobile,
      city: leadCity,
      targetCountry: leadCountry,
      source: 'recycled_lead',
      notes: '[Recycled Lead: Auto-Distributed via Apply Logic]',
    });

    return NextResponse.json({
      success: true,
      message: 'Recycled lead successfully distributed via /apply logic.',
      data: result,
    });
  } catch (error) {
    return accessFailure(error);
  }
}
