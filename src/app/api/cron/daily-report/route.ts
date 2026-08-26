// ফাইল পাথ: src/app/api/cron/daily-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    // ১. সরাসরি HTTP Fetch ব্যবহার করে ইমেজ কল করা (এটি Next.js বিল্ড এরর এড়াবে)
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 
                    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://www.alislahint.com');
    const ogUrl = `${siteUrl}/api/reports/daily-og?t=${Date.now()}`;

    const response = await fetch(ogUrl);
    if (!response.ok) throw new Error("Failed to fetch OG Image from generator");
    
    // ২. ছবিটিকে বাইনারি Buffer থেকে Base64 ডেটাতে কনভার্ট করা (UltraMsg এক্সটেনশন এরর ফিক্স)
    const arrayBuffer = await response.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);
    const base64Image = `data:image/png;base64,${imageBuffer.toString('base64')}`;

    // (ঐচ্ছিক) Supabase-এ ব্যাকআপ হিসেবে সেভ রাখা
    const fileName = `daily_report_alislah_${Date.now()}.png`;
    supabase.storage.from('receipts').upload(fileName, imageBuffer, { contentType: 'image/png', upsert: true }).catch(() => {});

    // ৩. UltraMsg Credentials ও গ্রুপ আইডি
    const instanceId = 'instance165313';
    const token = 'j4wmrhbthtv5m0w5';
    const targetGroupOrPhone = '120363071218491589@g.us'; 
    
    const caption = `📊 *Live Performance Update*\n🏢 AL ISLAH INT. (RL-1628)`;

    // ৪. UltraMsg-এ form-urlencoded দিয়ে Base64 পাঠানো
    const waParams = new URLSearchParams();
    waParams.append('token', token);
    waParams.append('to', targetGroupOrPhone);
    waParams.append('image', base64Image);
    waParams.append('caption', caption);

    const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/x-www-form-urlencoded' 
      },
      body: waParams.toString()
    });

    const waData = await waRes.json();

    return NextResponse.json({ 
      success: true, 
      message: "Report sent to WhatsApp successfully!", 
      ultramsg_response: waData 
    });
  } catch (error: any) {
    console.error("Cron Job Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}