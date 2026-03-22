import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET(req: Request) {
  try {
    const now = new Date().getTime();

    // ১. ডাটাবেস থেকে শুধু Pending ইন্টারভিউগুলো আনা
    const { data: interviews, error } = await supabase
      .from('interview_list')
      .select('*')
      .eq('result', 'Pending')
      .not('appointment_date', 'is', null);

    if (error) throw error;
    
    if (!interviews || interviews.length === 0) {
      return NextResponse.json({ message: "No pending interviews found." });
    }

    // ২. স্টাফদের ফোন নাম্বারের লিস্ট আনা (মেসেজে দেখানোর জন্য)
    const { data: staffData } = await supabase.from('staff_list').select('name, phone');
    const staffMap: Record<string, string> = {};
    if (staffData) {
      staffData.forEach(s => {
        if (s.name && s.phone) {
          staffMap[s.name] = s.phone.replace(/\D/g, "");
        }
      });
    }

    const instanceId = "instance165608";
    const token = "u5vg1nipbiuzwz34";
    let sentCount = 0;

    // ৩. মেসেজ পাঠানোর লজিক ও ক্যালকুলেশন
    for (const item of interviews) {
      const aptDateStr = `${item.appointment_date}T10:00:00`;
      const aptTime = new Date(aptDateStr).getTime();
      const diffMs = aptTime - now;

      if (diffMs <= 0) continue; // সময় পার হয়ে গেলে বাদ

      const hoursLeft = diffMs / (1000 * 60 * 60);
      const staffPhone = staffMap[item.staff_ref] || "01964716016";

      // ক্যান্ডিডেটের নাম্বার ফরম্যাট
      let cleanPhone = item.mobile.replace(/\D/g, "");
      if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
      if (!cleanPhone.startsWith("+")) cleanPhone = "+" + cleanPhone;

      if (cleanPhone.length < 13) continue;

      // ⏳ ২৪ ঘণ্টার রিমাইন্ডার
      if (hoursLeft <= 24 && hoursLeft > 16 && !item.reminder_24h_sent) {
        const msg24h = `⏳ *ইন্টারভিউ রিমাইন্ডার! (আগামীকাল)*\n\nহ্যালো *${item.name}*,\nমনে করিয়ে দিচ্ছি, আগামীকাল সকাল ১০টায় *AL ISLAH INTERNATIONAL (RL-1628)*-এর হেড অফিসে আপনার ইন্টারভিউ শিডিউল করা আছে। \n\nদয়া করে নির্ধারিত সময়ের অন্তত ১৫ মিনিট আগে অফিসে উপস্থিত থাকবেন এবং আপনার মূল পাসপোর্টটি সাথে রাখতে ভুলবেন না! \n\n🗺️ *গুগল ম্যাপ:* https://maps.app.goo.gl/uFhpk9eBA45J6cnY7\n\n📞 *যেকোনো প্রয়োজনে যোগাযোগ করুন:*\n${item.staff_ref} - ${staffPhone}\n\nশুভকামনা! 🤝`;
        
        await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token, to: cleanPhone, body: msg24h })
        });

        await supabase.from('interview_list').update({ reminder_24h_sent: true }).eq('id', item.id);
        sentCount++;
      }

      // ⏰ ১৬ ঘণ্টার ফাইনাল রিমাইন্ডার
      if (hoursLeft <= 16 && !item.reminder_16h_sent) {
        const msg16h = `⏰ *ফাইনাল রিমাইন্ডার!*\n\nহ্যালো *${item.name}*,\nআপনার ইন্টারভিউয়ের আর মাত্র *১৬ ঘণ্টা* বাকি! 🚀\n\nআশা করছি আপনি প্রস্তুত আছেন। দয়া করে আপনার মূল পাসপোর্ট ও প্রয়োজনীয় কাগজপত্র গুছিয়ে রাখুন। আগামীকাল সকাল ১০টায় আপনার জন্য আমাদের অফিস টিম অপেক্ষা করবে। \n\n🗺️ *লোকেশন:* https://maps.app.goo.gl/uFhpk9eBA45J6cnY7\n📞 *হেল্পলাইন:* ${staffPhone}\n\nধন্যবাদ। ✨`;
        
        await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token, to: cleanPhone, body: msg16h })
        });

        await supabase.from('interview_list').update({ reminder_16h_sent: true }).eq('id', item.id);
        sentCount++;
      }
    }

    return NextResponse.json({ success: true, messagesSent: sentCount });
  } catch (error: any) {
    console.error("Cron Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}