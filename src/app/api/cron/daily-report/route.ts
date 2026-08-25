// ফাইল পাথ: src/app/api/cron/daily-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    // 1. Generate the image from alislahint website
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.alislahint.com';
    const ogUrl = `${siteUrl}/api/reports/daily-og?t=${Date.now()}`;

    const response = await fetch(ogUrl);
    if (!response.ok) throw new Error("Failed to fetch OG Image");
    
    const blob = await response.blob();
    const fileName = `daily_report_alislah_${Date.now()}.png`;

    // 2. Upload to Supabase to get a public URL
    const { error: uploadError } = await supabase.storage
      .from('receipts')
      .upload(fileName, blob, { contentType: 'image/png', upsert: true });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
    const imageUrl = publicUrlData.publicUrl;

    // 3. Send to WhatsApp Group via UltraMsg
    const instanceId = 'instance165313';
    const token = 'j4wmrhbthtv5m0w5';
    
    // 🚀 আপনার WhatsApp গ্রুপ আইডি
    const targetGroupOrPhone = '120363071218491589@g.us'; 
    
    const caption = `📊 *Daily Staff Performance Report*\n\nআজকের শীর্ষ ৩ জন কর্মী এবং যাদের পারফরম্যান্স জিরো তাদের তালিকা দেওয়া হলো।\n\nদয়া করে পেন্ডিং লিডগুলোতে দ্রুত যোগাযোগ সম্পন্ন করুন।\n\n🏢 AL ISLAH INTERNATIONAL (RL-1628)`;

    const waParams = new URLSearchParams();
    waParams.append('token', token);
    waParams.append('to', targetGroupOrPhone);
    waParams.append('image', imageUrl);
    waParams.append('caption', caption);

    const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: waParams.toString()
    });

    const waData = await waRes.json();

    return NextResponse.json({ success: true, message: "Report sent to WhatsApp!", data: waData });
  } catch (error: any) {
    console.error("Cron Job Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}