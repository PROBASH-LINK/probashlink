// ফাইল পাথ: src/app/api/cron/whatsapp-warning/route.ts

import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const toBnNum = (num: number | string) => {
  const bnDigits =['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

const sendUltraMsg = async (phone: string, message: string) => {
  const instanceId = 'instance165313';
  const token = 'j4wmrhbthtv5m0w5';
  const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;

  const formattedPhone = phone.startsWith('+') ? phone : `+${phone}`;
  
  const params = new URLSearchParams();
  params.append('token', token);
  params.append('to', formattedPhone);
  params.append('body', message);

  try {
      await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString()
      });
  } catch (err) {
      console.error("WhatsApp API Error:", err);
  }
};

export async function GET(request: Request) {
  const debugLogs: any[] = [];

  try {
    // 🚀 সিকিউরিটি অন আছে, যাতে শুধু ক্রন জব রান করতে পারে
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    debugLogs.push("Cron job started...");

    const { data: staffData } = await supabase.from('staff_list').select('name, phone');
    const staffPhoneMap: Record<string, string> = {};
    if (staffData) {
        staffData.forEach(s => {
            if (s.name) staffPhoneMap[s.name.trim()] = s.phone;
        });
    }

    const { data: passports, error } = await supabase
      .from('passport_list')
      .select('name, passport_no, staff, amount, due, status, visa_status, visa_submission_status, visa_issued_date')
      .neq('status', 'Delivered')
      .or('visa_status.eq.DONE,visa_submission_status.eq.ISSUE VISA');

    if (error) {
        debugLogs.push(`DB Error: ${error.message}`);
        throw new Error('Failed to fetch data');
    }

    debugLogs.push(`Total Visa Issued & Not Delivered found: ${passports?.length || 0}`);

    let sentCount = 0;

    for (const item of passports || []) {
      
      const paidAmount = (item.amount || 0) - (item.due || 0);
      let daysPassed = 0;

      if (item.visa_issued_date) {
          const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
          daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      }

      if (daysPassed > 90) {
          debugLogs.push(`Skipping PP: ${item.passport_no} | Days Passed: ${daysPassed} (> 90 days)`);
          continue;
      }

      let rawStaffPhone = staffPhoneMap[item.staff ? item.staff.trim() : ""] || "";
      let apiStaffPhone = rawStaffPhone;
      
      if (apiStaffPhone.startsWith("01")) {
          apiStaffPhone = "88" + apiStaffPhone;
      }

      const bnDays = toBnNum(daysPassed);
      const bnPaid = toBnNum(paidAmount);
      const staffName = item.staff || "অফিস প্রতিনিধি";

      debugLogs.push(`Checking PP: ${item.passport_no} | Days Passed: ${daysPassed} | Paid: ${paidAmount} | Phone: ${apiStaffPhone || "NOT FOUND"}`);

      // ========================================================
      // 🚨 ১. ভিসা মেয়াদের এলার্ট (৭৫ দিন বা তার বেশি হলে যাবে)
      // ========================================================
      if (daysPassed >= 75) {
          if (apiStaffPhone) {
              const expiryMsg = `🚨 Expire Visas (> 75 Days)\n\n🚨 জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):\nHello ${staffName}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ইতিমধ্যে ${bnDays} দিন পার হয়ে গেছে。\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন。\n⚠️ সতর্কতা: অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে না。\n\n- AL ISLAH INT. RL-1628`;
              
              await sendUltraMsg(apiStaffPhone, expiryMsg);
              sentCount++;
              debugLogs.push(`✅ Expiry Msg Sent: ${item.passport_no} to ${staffName}`);
              
              await new Promise(resolve => setTimeout(resolve, 500)); 
          }
      }
      
      // ========================================================
      // ⚠️ ২. পেমেন্ট ওয়ার্নিং (ভিসা ইস্যুর পর থেকেই এবং ৫০ হাজারের কম)
      // ========================================================
      if (daysPassed >= 0 && paidAmount < 50000) {
          if (apiStaffPhone) {
              // 🚀 Smart Days Logic: ০ দিন হলে একরকম, বেশি হলে আরেকরকম
              let daysText = `ভিসা স্ট্যাম্পিং হওয়ার ${bnDays} দিন পার হয়ে গেছে।`;
              if (daysPassed === 0 || !item.visa_issued_date) {
                  daysText = `ভিসা ইতিমধ্যে স্ট্যাম্পিং হয়েছে।`;
              }

              // 🚀 Text Update: (Payment < 50k) removed
              const staffMessage = `⚠️ Due Visas\n\n⚠️ জরুরী নোটিশ:\nHello ${staffName}, আপনার ক্যান্ডিডেট ${item.name} (${item.passport_no})-এর ${daysText} পেমেন্ট হয়েছে মাত্র ${bnPaid} ৳।\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n• AL ISLAH INT. RL-1628`;
              
              await sendUltraMsg(apiStaffPhone, staffMessage);
              sentCount++;
              debugLogs.push(`✅ Due Msg Sent: ${item.passport_no} to ${staffName}`);
          }
      }
      
      await new Promise(resolve => setTimeout(resolve, 400));
    }

    return NextResponse.json({ success: true, message: `Successfully sent ${sentCount} warning messages.`, logs: debugLogs });
    
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message, logs: debugLogs }, { status: 500 });
  }
}