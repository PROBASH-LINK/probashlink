// ফাইল পাথ: src/app/api/cron/daily-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
// 🚀 FIXED: রিলেটিভ পাথের বদলে অ্যাবসোলিউট (Absolute) পাথ ব্যবহার করা হয়েছে
import { GET as generateOGImage } from '@/app/api/reports/daily-og/route';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    // ১. সরাসরি ফাংশন কল করে ইমেজ তৈরি করা
    const ogResponse = await generateOGImage();
    
    // ২. অরিজিনাল ছবিটিকে বাইনারি Buffer থেকে Base64 ডেটাতে কনভার্ট করা
    const arrayBuffer = await ogResponse.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);
    const base64Image = `data:image/png;base64,${imageBuffer.toString('base64')}`;

    // (ঐচ্ছিক) Supabase-এ ব্যাকআপ হিসেবে সেভ রাখা
    const fileName = `daily_report_alislah_${Date.now()}.png`;
    supabase.storage.from('receipts').upload(fileName, imageBuffer, { contentType: 'image/png', upsert: true }).catch(() => {});

    // ৩. UltraMsg Credentials ও আপনার গ্রুপ আইডি
    const instanceId = 'instance165313';
    const token = 'j4wmrhbthtv5m0w5';
    const targetGroupOrPhone = '120363071218491589@g.us'; 
    
    // 🚀 আপডেট করা মেসেজ (খুবই সংক্ষেপে)
    const caption = `📊 *Live Performance Update*\n🏢 AL ISLAH INT. (RL-1628)`;

    // ৪. UltraMsg-এ form-urlencoded আকারে Base64 ইমেজ সরাসরি পাঠানো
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
      message: "Hourly report sent to WhatsApp successfully!", 
      ultramsg_response: waData 
    });
  } catch (error: any) {
    console.error("Cron Job Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}