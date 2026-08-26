// ফাইল পাথ: src/app/api/cron/daily-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    // ১. ইমেজ জেনারেটর URL
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 
                    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://www.alislahint.com');
    const ogUrl = `${siteUrl}/api/reports/daily-og?t=${Date.now()}`;

    const response = await fetch(ogUrl);
    if (!response.ok) throw new Error("Failed to fetch OG Image from generator");
    
    // ২. ছবিটিকে সরাসরি Base64 এ কনভার্ট করা (লিংক ব্লকিং এড়ানোর জন্য)
    const arrayBuffer = await response.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);
    const base64Image = `data:image/png;base64,${imageBuffer.toString('base64')}`;
    
    // (ঐচ্ছিক) Supabase এ ব্যাকআপ হিসেবে সেভ রাখা
    const fileName = `daily_report_alislah_${Date.now()}.png`;
    supabase.storage.from('receipts').upload(fileName, imageBuffer, { contentType: 'image/png', upsert: true }).catch(() => {});

    // ৩. UltraMsg Credentials ও গ্রুপ আইডি
    const instanceId = 'instance165313';
    const token = 'j4wmrhbthtv5m0w5';
    const targetGroupOrPhone = '120363071218491589@g.us'; 
    
    const caption = `📊 *Daily Staff Performance Report*\n\nআজকের শীর্ষ ৩ জন স্টাফ এবং যাদের পারফরম্যান্স জিরো তাদের তালিকা ছবিতে দেওয়া হলো।\n\n⚡ দয়া করে পেন্ডিং লিডগুলোতে দ্রুত যোগাযোগ সম্পন্ন করুন।\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*`;

    // ৪. সরাসরি JSON Payload এ Base64 ইমেজ পাঠানো
    const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: token,
        to: targetGroupOrPhone,
        image: base64Image,
        caption: caption
      })
    });

    const waData = await waRes.json();

    return NextResponse.json({ 
      success: true, 
      message: "Report sent to WhatsApp successfully!", 
      method: "Direct Base64 Stream",
      ultramsg_response: waData 
    });
  } catch (error: any) {
    console.error("Cron Job Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}