// ফাইল পাথ: src/app/api/cron/lead-automation/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// 🚀 লিড সার্ভিসের UltraMsg ক্রেডেনশিয়াল
const instanceId = 'instance165608';
const token = 'u5vg1nipbiuzwz34';

export async function GET() {
  try {
    const now = new Date();
    const bdHour = parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', hour: 'numeric', hour12: false }).format(now), 10);

    const { data: activeStaffs } = await supabase
      .from('staff_list')
      .select('*')
      .eq('on_ad', true);

    const staffs = activeStaffs || [];

    // ১. ২০ মিনিট পার হওয়া SLA লিড রি-অ্যাসাইন
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.alislahint.com';
    await fetch(`${siteUrl}/api/cron/reassign-sla`, { cache: 'no-store' }).catch(() => {});

    // ২. ডেড লিড রিসাইক্লিং (সকাল ১০টা - সন্ধ্যা ৬টা)
    if (bdHour >= 10 && bdHour <= 18 && staffs.length > 0) {
      const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const { data: deadLeads } = await supabase
        .from('leads')
        .select('*')
        .lt('created_at', thirtyDaysAgoIso)
        .in('status', ['Cancelled', 'No Answer', 'Not Interested', 'New'])
        .limit(staffs.length);

      if (deadLeads && deadLeads.length > 0) {
        for (let i = 0; i < deadLeads.length; i++) {
          const lead = deadLeads[i];
          const assignedStaff = staffs[i % staffs.length];
          const staffName = assignedStaff.name || assignedStaff.username;
          const staffPhone = assignedStaff.phone || "01964716016";

          await supabase.from('leads').update({
            assigned_to: assignedStaff.username,
            status: 'New',
            created_at: new Date().toISOString()
          }).eq('id', lead.id);

          let staffPhoneForApi = staffPhone.replace(/\D/g, "");
          if (staffPhoneForApi.startsWith("01")) staffPhoneForApi = "88" + staffPhoneForApi;

          const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${lead.id}&u=${assignedStaff.username}&key=alislah_auth_1628`;
          const staffAlert = `🔥 *রিসাইকেল্ড প্রাইম লিড!*\n\n👤 *নাম:* ${lead.name}\n📱 *মোবাইল:* ${lead.mobile}\n🌍 *দেশ:* ${lead.target_country}\n\n🔗 *কল করতে ক্লিক করুন:*\n${magicLink}`;

          const waStaffParams = new URLSearchParams();
          waStaffParams.append('token', token);
          waStaffParams.append('to', `${staffPhoneForApi}@c.us`);
          waStaffParams.append('body', staffAlert);

          fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: waStaffParams.toString()
          });

          // 📲 কাস্টমারকে পাঠানো মেসেজে নতুন স্টাফের নাম + ফোন নম্বর
          let clientPhone = lead.mobile.replace(/\D/g, "");
          if (clientPhone.startsWith("0")) clientPhone = "88" + clientPhone;

          const applyDate = new Date(lead.created_at).toLocaleDateString('en-GB');
          const clientRecycleMsg = `আসসালামু আলাইকুম *${lead.name}*!\n\nআপনি পূর্বে *${applyDate}* তারিখে *AL ISLAH INTERNATIONAL (RL-1628)*-এ *${lead.target_country || 'বিদেশ'}* ভিসার জন্য আবেদন করেছিলেন।\n\nবর্তমানে নতুন কোটায় সরকারিভাবে ভিসা প্রসেসিং চলছে। আপনি কি এখনো বিদেশে যেতে আগ্রহী?\n\nআপনার ফাইলটির নতুন দায়িত্বে আছেন:\n👤 *কনসালট্যান্ট:* ${staffName}\n📞 *মোবাইল / WhatsApp:* ${staffPhone}\n\nসরাসরি কথা বলতে ক্লিক করুন:\n👉 https://wa.me/${staffPhoneForApi}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${staffName}, আমি ভিসা প্রসেসিং এর বিষয়ে জানতে চাচ্ছি।`)}`;

          const waClientParams = new URLSearchParams();
          waClientParams.append('token', token);
          waClientParams.append('to', `${clientPhone}@c.us`);
          waClientParams.append('body', clientRecycleMsg);

          fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: waClientParams.toString()
          });
        }
      }
    }

    // ৩. অফিস ভিজিট রিমাইন্ডার (সন্ধ্যা ৬টায়)
    if (bdHour === 18) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(tomorrow);

      const { data: tomorrowVisits } = await supabase
        .from('leads')
        .select('*')
        .eq('visit_date', tomorrowStr);

      if (tomorrowVisits && tomorrowVisits.length > 0) {
        for (const visit of tomorrowVisits) {
          const staffObj = staffs.find(s => s.username === visit.assigned_to);
          const staffName = staffObj?.name || visit.assigned_to;
          const staffPhone = staffObj?.phone || "01964716016";

          let clientPhone = visit.mobile.replace(/\D/g, "");
          if (clientPhone.startsWith("0")) clientPhone = "88" + clientPhone;

          // 📲 অফিস ভিজিট মেসেজে দায়িত্বপ্রাপ্ত স্টাফের নাম + ফোন নম্বর
          const reminderMsg = `আসসালামু আলাইকুম *${visit.name}*!\n\nআগামীকাল *AL ISLAH INTERNATIONAL (RL-1628)* অফিসে আপনার আসার নির্ধারিত দিন।\n\n👤 *আপনার কনসালট্যান্ট:* ${staffName}\n📞 *মোবাইল / WhatsApp:* ${staffPhone}\n\n🏢 *অফিসের ঠিকানা:* আল ইসলাহ ইন্টারন্যাশনাল, স্যুট-৪/এ, পুরানা পল্টন, ঢাকা।\n📍 *লোকেশন:* https://maps.google.com\n\nঅফিসে পৌঁছানোর পর কনসালট্যান্টের সাথে যোগাযোগ করুন।`;

          const waParams = new URLSearchParams();
          waParams.append('token', token);
          waParams.append('to', `${clientPhone}@c.us`);
          waParams.append('body', reminderMsg);

          fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: waParams.toString()
          });
        }
      }
    }

    return NextResponse.json({ success: true, message: "Lead automations executed successfully!" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}