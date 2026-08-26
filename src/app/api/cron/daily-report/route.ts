// ফাইল পাথ: src/app/api/cron/daily-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    // ১. ইমেজ জেনারেটরের URL নির্ধারণ
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 
                    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://www.alislahint.com');
    const ogUrl = `${siteUrl}/api/reports/daily-og?t=${Date.now()}`;

    let imageUrl: string | null = null;

    // ২. ইমেজ ফেচ ও Supabase Storage-এ ব্যাকআপ আপলোড
    try {
      const response = await fetch(ogUrl);
      if (response.ok) {
        const blob = await response.blob();
        const fileName = `daily_report_alislah_${Date.now()}.png`;

        const { error: uploadError } = await supabase.storage
          .from('receipts')
          .upload(fileName, blob, { contentType: 'image/png', upsert: true });

        if (!uploadError) {
          const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
          imageUrl = publicUrlData.publicUrl;
        } else {
          imageUrl = ogUrl; // Supabase ফেইল করলে সরাসরি OG লিঙ্ক ব্যবহার করবে
        }
      } else {
        imageUrl = ogUrl;
      }
    } catch (e) {
      imageUrl = ogUrl;
    }

    // ৩. UltraMsg Credentials ও গ্রুপ আইডি
    const instanceId = 'instance165313';
    const token = 'j4wmrhbthtv5m0w5';
    const targetGroupOrPhone = '120363071218491589@g.us'; 
    
    const caption = `📊 *Daily Staff Performance Report*\n\nআজকের শীর্ষ ৩ জন স্টাফ এবং যাদের পারফরম্যান্স জিরো তাদের তালিকা ছবিতে দেওয়া হলো।\n\n⚡ দয়া করে পেন্ডিং লিডগুলোতে দ্রুত যোগাযোগ সম্পন্ন করুন।\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*`;

    const waParams = new URLSearchParams();
    waParams.append('token', token);
    waParams.append('to', targetGroupOrPhone);
    if (imageUrl) waParams.append('image', imageUrl);
    waParams.append('caption', caption);

    const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: waParams.toString()
    });

    const waData = await waRes.json();

    return NextResponse.json({ 
      success: true, 
      message: "Report sent to WhatsApp successfully!", 
      image_used: imageUrl,
      ultramsg_response: waData 
    });
  } catch (error: any) {
    console.error("Cron Job Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}