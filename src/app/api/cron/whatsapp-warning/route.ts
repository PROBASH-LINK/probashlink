// ফাইল পাথ: src/app/api/cron/whatsapp-warning/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Supabase ক্লায়েন্ট (সার্ভার সাইডের জন্য)
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET(request: Request) {
  try {
    // Vercel Cron সিকিউরিটি চেক (যাতে বাইরের কেউ কল করতে না পারে)
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    // ১. ডাটাবেস থেকে শুধু Visa Issued ক্যান্ডিডেটদের আনা
    const { data: passports, error } = await supabase
      .from('passport_list')
      .select('*')
      .eq('status', 'Visa Issued');

    if (error || !passports) throw new Error('Failed to fetch data');

    let sentCount = 0;

    // ২. চেক করা কার কার ৩ দিন পার হয়েছে এবং ১ লাখের কম পেমেন্ট
    for (const item of passports) {
      const paidAmount = (item.amount || 0) - (item.due || 0);
      let daysPassed = 0;
      
      if (item.visa_issued_date) {
        const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
        daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      }

      if (daysPassed >= 3 && paidAmount < 100000) {
        // স্টাফের নম্বর খোঁজা
        const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).single();
        let phone = staffData?.phone || "";

        if (phone) {
          if (phone.startsWith("01")) phone = "88" + phone;

          // মেসেজ টেমপ্লেট
          const bnDays = daysPassed.toString().replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[parseInt(d)]);
          const bnPaid = paidAmount.toString().replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[parseInt(d)]);
          
          const message = `⚠️ *জরুরী নোটিশ:*\nHello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার *${bnDays} দিন* পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${bnPaid} ৳।\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n- *AL ISLAH INT. RL-1628*`;

          // ৩. UltraMsg API এর মাধ্যমে WhatsApp মেসেজ পাঠানো
          const instanceId = process.env.ULTRAMSG_INSTANCE_ID; // আপনার UltraMsg Instance ID
          const token = process.env.ULTRAMSG_TOKEN; // আপনার UltraMsg Token

          const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
          const params = new URLSearchParams({
            token: token!,
            to: `+${phone}`,
            body: message
          });

          // মেসেজ সেন্ড রিকোয়েস্ট
          await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString()
          });

          sentCount++;
        }
      }
    }

    return NextResponse.json({ success: true, message: `Successfully sent ${sentCount} warning messages.` });
    
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}