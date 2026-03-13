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
    // Vercel Cron সিকিউরিটি চেক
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
    const instanceId = process.env.ULTRAMSG_INSTANCE_ID; 
    const token = process.env.ULTRAMSG_TOKEN; 

    // UltraMsg API এর মাধ্যমে মেসেজ পাঠানোর হেল্পার ফাংশন
    const sendUltraMsg = async (phone: string, body: string) => {
        const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
        const params = new URLSearchParams({
            token: token!,
            to: `+${phone}`,
            body: body
        });
        await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString()
        });
    };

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
        let staffPhone = staffData?.phone || "";

        if (staffPhone) {
          // স্টাফের নাম্বার ফরম্যাটিং (UltraMsg এর জন্য)
          if (staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;

          // বাংলা সংখ্যায় কনভার্ট
          const bnDays = daysPassed.toString().replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[parseInt(d)]);
          const bnPaid = paidAmount.toString().replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[parseInt(d)]);
          
          // ============================================
          // ============================================
// 📩 ১. স্টাফের (এজেন্ট) মেসেজ (আপডেট করা টেমপ্লেট)
// ============================================
const staffMessage = `⚠️ জরুরী নোটিশ:\nHello ${item.staff}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ${bnDays} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${bnPaid} ৳।\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•⁠  ⁠AL ISLAH INT. RL-1628`;

          await sendUltraMsg(staffPhone, staffMessage);
          sentCount++; // কাউন্ট বাড়ালাম

          // ============================================
          // 📩 ২. কাস্টমারের (ক্যান্ডিডেট) মেসেজ 
          // ============================================
          let customerPhone = item.mobile || "";
          
          if (customerPhone) {
              // কাস্টমারের নাম্বার ফরম্যাটিং (UltraMsg এর জন্য)
              if (customerPhone.startsWith("01")) customerPhone = "88" + customerPhone;
              
              // মেসেজের ভিতরে দেখানোর জন্য স্টাফের নাম্বারের আগে 88 সরিয়ে দেওয়া (যাতে কাস্টমার সহজে কল করতে পারে)
              const displayStaffPhone = staffData.phone.startsWith("01") ? staffData.phone : `0${staffPhone.replace(/^88/, '')}`;
              
              const customerMessage = `⚠️ *চূড়ান্ত সতর্কতা (Final Warning):*\n\nপ্রিয় ${item.name} (পাসপোর্ট: ${item.passport_no}),\nআপনার ভিসা স্ট্যাম্পিং সম্পন্ন হওয়ার পর ইতিমধ্যে ${bnDays} দিন পার হয়ে গেছে। কিন্তু এ পর্যন্ত আপনার পেমেন্ট জমা হয়েছে মাত্র ${bnPaid} ৳, যা সম্পূর্ণ অগ্রহণযোগ্য।\n\nদয়া করে অতি দ্রুত আমাদের অফিস প্রতিনিধি ${item.staff} (মোবাইল: ${displayStaffPhone})-এর সাথে যোগাযোগ করে আপনার বকেয়া পেমেন্ট জমা করার ব্যবস্থা করুন。\n\n🚨 *সতর্কতা:* নির্ধারিত সময়ের মধ্যে পেমেন্ট ক্লিয়ার না হলে আপনার প্রসেসিং স্থগিত করা হবে এবং আপনার ভিসা বাতিল (Cancel) করার পদক্ষেপ নেওয়া হবে। এর সম্পূর্ণ দায়ভার আপনার উপর বর্তাবে।\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

              await sendUltraMsg(customerPhone, customerMessage);
              sentCount++; // কাউন্ট বাড়ালাম
          }
        }
      }
    }

    return NextResponse.json({ success: true, message: `Successfully sent ${sentCount} warning messages.` });
    
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}