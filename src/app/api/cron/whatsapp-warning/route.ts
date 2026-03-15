// ফাইল পাথ: src/app/api/cron/whatsapp-warning/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const toBnNum = (num: number | string) => {
  const bnDigits =['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    const { data: passports, error } = await supabase
      .from('passport_list')
      .select('*')
      .eq('status', 'Visa Issued');

    if (error || !passports) throw new Error('Failed to fetch data');

    let sentCount = 0;
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://alislahint.com';

    for (const item of passports) {
      const paidAmount = (item.amount || 0) - (item.due || 0);
      let daysPassed = 0;
      
      if (item.visa_issued_date) {
        const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
        daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      }

      const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).maybeSingle();
      
      // 🚀 ফিক্স: স্টাফের নাম্বার না পেলেও কাস্টমার যেন মেসেজ পায়, তাই স্কিপ না করে ভেরিয়েবল সেট করা হয়েছে
      let rawStaffPhone = staffData?.phone || "";
      let apiStaffPhone = rawStaffPhone;
      
      if (apiStaffPhone.startsWith("01")) {
          apiStaffPhone = "88" + apiStaffPhone;
      }

      // কাস্টমারের মেসেজে দেখানোর জন্য স্টাফের নাম্বারের ফরম্যাটিং
      let displayStaffPhone = rawStaffPhone;
      if (displayStaffPhone.startsWith("+88")) {
          displayStaffPhone = displayStaffPhone.slice(3);
      } else if (displayStaffPhone.startsWith("88")) {
          displayStaffPhone = displayStaffPhone.slice(2);
      }
      
      if (!displayStaffPhone) {
          displayStaffPhone = "অফিস নাম্বার"; // যদি ডাটাবেজে স্টাফের নাম্বার না থাকে
      }

      const bnDays = toBnNum(daysPassed);
      const bnPaid = toBnNum(paidAmount);
      const staffName = item.staff || "অফিস প্রতিনিধি";
      
      // ========================================================
      // 🚨 ১. ভিসা মেয়াদের এলার্ট (৭৫ থেকে ৯০ দিন) - টপ প্রায়োরিটি
      // ========================================================
      if (daysPassed >= 75 && daysPassed <= 90) {
          if (apiStaffPhone) {
              const expiryMsg = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${staffName}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${bnDays} দিন* পার হয়ে গেছে。\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন。\n\n⚠️ *সতর্কতা:* অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে হৈবে না。\n\n- *AL ISLAH INT. RL-1628*`;
              
              await fetch(`${baseUrl}/api/send-whatsapp`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ phone: apiStaffPhone, message: expiryMsg, target: 'staff' })
              });
              sentCount++;
          }
      }
      
      // ========================================================
      // ⚠️ ২. পেমেন্ট ওয়ার্নিং (৩ দিন পার এবং ৫০ হাজারের কম)
      // ========================================================
      else if (daysPassed >= 3 && paidAmount < 50000) {
          // স্টাফের মেসেজ
          if (apiStaffPhone) {
              const staffMessage = `⚠️ জরুরী নোটিশ:\nHello ${staffName}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ${bnDays} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${bnPaid} ৳。\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•  AL ISLAH INT. RL-1628`;
              await fetch(`${baseUrl}/api/send-whatsapp`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ phone: apiStaffPhone, message: staffMessage, target: 'staff' })
              });
              sentCount++;
          }

          // কাস্টমারের মেসেজ (স্টাফের ডাটা না পেলেও এটি যাবে)
          let customerPhone = item.mobile || "";
          if (customerPhone) {
              let apiCustomerPhone = customerPhone.startsWith("01") ? "88" + customerPhone : customerPhone;
              
              // 🚀 ফিক্স: কাস্টমারের মেসেজে স্টাফের নাম ও নাম্বার বোল্ড করে দেওয়া হয়েছে
              const customerMessage = `⚠️ *চূড়ান্ত সতর্কতা (Final Warning):*\n\nপ্রিয় ${item.name} (পাসপোর্ট: ${item.passport_no}),\nআপনার ভিসা স্ট্যাম্পিং সম্পন্ন হওয়ার পর ইতিমধ্যে ${bnDays} দিন পার হয়ে গেছে। কিন্তু এ পর্যন্ত আপনার পেমেন্ট জমা হয়েছে মাত্র ${bnPaid} ৳, যা সম্পূর্ণ অগ্রহণযোগ্য。\n\nদয়া করে অতি দ্রুত আমাদের অফিস প্রতিনিধি *${staffName}* (মোবাইল: *${displayStaffPhone}*) এর সাথে যোগাযোগ করে আপনার বকেয়া পেমেন্ট জমা করার ব্যবস্থা করুন。\n\n🚨 *সতর্কতা:* নির্ধারিত সময়ের মধ্যে পেমেন্ট ক্লিয়ার না হলে আপনার প্রসেসিং স্থগিত করা হবে এবং ভিসা বাতিল (Cancel) করার পদক্ষেপ নেওয়া হবে। এর সম্পূর্ণ দায়ভার আপনার উপর বর্তাবে。\n\n• AL ISLAH INTERNATIONAL (RL-1628)`;
              
              await fetch(`${baseUrl}/api/send-whatsapp`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ phone: apiCustomerPhone, message: customerMessage, target: 'customer' })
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