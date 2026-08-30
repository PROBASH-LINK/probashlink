// ফাইল পাথ: src/app/api/cron/reassign-sla/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// 🚀 লিড সার্ভিসের UltraMsg ক্রেডেনশিয়াল
const instanceId = 'instance165608';
const token = 'u5vg1nipbiuzwz34';

export async function GET() {
  try {
    const nowTime = Date.now();
    // ঠিক ২০ মিনিট আগের টাইমস্ট্যাম্প
    const twentyMinsAgoIso = new Date(nowTime - 20 * 60 * 1000).toISOString();

    // বাংলাদেশ সময় অনুযায়ী আজকের দিন শুরুর টাইমস্ট্যাম্প (00:00 BDT)
    const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    const utcStartIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

    // ১. ২০ মিনিটের বেশি সময় ধরে 'New' (আনকল্ড) অবস্থায় থাকা লিডগুলো ফেচ করা
    const { data: expiredLeads } = await supabase
      .from('leads')
      .select('*')
      .eq('status', 'New')
      .lt('created_at', twentyMinsAgoIso)
      .limit(10);

    if (!expiredLeads || expiredLeads.length === 0) {
      return NextResponse.json({ 
        success: true, 
        message: "No expired SLA leads found at this minute.", 
        reassignedCount: 0 
      });
    }

    // ২. অন-অ্যাড চালু থাকা সকল সক্রিয় স্টাফদের তালিকা
    const { data: activeStaffs } = await supabase
      .from('staff_list')
      .select('id, name, username, phone, on_ad, admin, last_active_at')
      .eq('on_ad', true)
      .order('id', { ascending: true });

    if (!activeStaffs || activeStaffs.length <= 1) {
      return NextResponse.json({ 
        success: false, 
        message: "Not enough active staff available to reassign." 
      });
    }

    // ৩. স্টাফদের আজকের লিড হিসাব
    const { data: todayLeads } = await supabase
      .from('leads')
      .select('id, assigned_to, status, created_at')
      .gte('created_at', utcStartIso);

    let reassignedCount = 0;

    for (const lead of expiredLeads) {
      const currentAssignedLower = (lead.assigned_to || '').toLowerCase().trim();

      // বর্তমান স্টাফকে বাদ দিয়ে বাকি যোগ্য স্টাফদের বাছাই
      const candidateStaffs = activeStaffs.filter(s => {
        const uLower = (s.username || '').toLowerCase().trim();
        const nLower = (s.name || '').toLowerCase().trim();
        return uLower !== currentAssignedLower && nLower !== currentAssignedLower;
      });

      if (candidateStaffs.length === 0) continue;

      // স্টাফদের আনকল্ড ও ডেইলি ক্যাপ যাচাই
      const evaluated = candidateStaffs.map(staff => {
        const uLower = (staff.username || '').toLowerCase().trim();
        const nLower = (staff.name || '').toLowerCase().trim();

        const myTodayLeads = (todayLeads || []).filter(l => {
          const aLower = (l.assigned_to || '').toLowerCase().trim();
          return aLower === uLower || aLower === nLower;
        });

        const uncalledCount = myTodayLeads.filter(l => l.status === 'New').length;
        const isCapExceeded = myTodayLeads.length >= 50;
        const isBlocked = uncalledCount >= 5;

        return {
          ...staff,
          uncalledCount,
          totalToday: myTodayLeads.length,
          isEligible: !isCapExceeded && !isBlocked
        };
      });

      let eligiblePool = evaluated.filter(s => s.isEligible);
      if (eligiblePool.length === 0) eligiblePool = evaluated.filter(s => !s.isCapExceeded);
      if (eligiblePool.length === 0) eligiblePool = evaluated;

      // সর্বনিম্ন আনকল্ড লিড থাকা যোগ্য স্টাফকে নির্ধারণ
      eligiblePool.sort((a, b) => a.uncalledCount - b.uncalledCount);
      const newStaff = eligiblePool[0];

      const newUsername = newStaff.username || newStaff.name;
      const newPhone = newStaff.phone || "";
      const staffWorkspace = (newStaff.admin && newStaff.admin !== "ALL") ? newStaff.admin : (lead.admin || "AL ISLAH INT");

      // ৪. ডাটাবেসে লিডটি নতুন স্টাফের নামে আপডেট ও টাইমস্ট্যাম্প রিসেট
      const { error: updateError } = await supabase
        .from('leads')
        .update({
          assigned_to: newUsername,
          created_at: new Date().toISOString(), // 🎯 নতুন ২০ মিনিটের ফ্রেশ টাইমস্ট্যাম্প
          status: 'New',
          notes: `[Auto-SLA Reassigned from ${lead.assigned_to}]`
        })
        .eq('id', lead.id);

      if (updateError) continue;

      reassignedCount++;

      // ৫. নতুন স্টাফের আজকের মোট লিড সংখ্যা
      const { count: dailyLeadCount } = await supabase
        .from('leads')
        .select('id', { count: 'exact' })
        .eq('assigned_to', newUsername)
        .gte('created_at', utcStartIso);

      const currentLeadNumber = (dailyLeadCount || 1).toString().padStart(2, '0');

      // 📲 ৬. নতুন স্টাফের WhatsApp-এ হুবহু "নতুন লিডের মতো" মেসেজ পাঠানো (instance165608)
      if (newPhone) {
        let staffPhoneForApi = newPhone.replace(/\D/g, "");
        if (staffPhoneForApi.startsWith("01")) staffPhoneForApi = "88" + staffPhoneForApi;

        const cleanMobile = lead.mobile.replace(/\D/g, "");
        const maskedMobile = cleanMobile.length === 11 
          ? cleanMobile.slice(0, 5) + "***" + cleanMobile.slice(-3) 
          : cleanMobile;

        const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${lead.id}&u=${newUsername}&key=alislah_auth_1628`;
        const staffMessage = `🎯 *আজকের লিড নং: ${currentLeadNumber}*\n\n👤 *ক্লায়েন্টের নাম:* ${lead.name}\n📱 *মোবাইল নম্বর:* ${maskedMobile}\n🌍 *গন্তব্য দেশ:* ${lead.target_country || 'Saudi Arabia'}\n🏢 *অফিস:* ${staffWorkspace}\n\n🔗 *কল করতে ও আপডেট দিতে নিচের লিংকে ক্লিক করুন:*\n${magicLink}`;

        const waStaffParams = new URLSearchParams();
        waStaffParams.append('token', token);
        waStaffParams.append('to', `${staffPhoneForApi}@c.us`);
        waStaffParams.append('body', staffMessage);

        fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: waStaffParams.toString()
        }).catch(err => console.error("Reassign WA Error:", err));
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `Reassigned ${reassignedCount} expired leads.`, 
      reassignedCount 
    });

  } catch (error: any) {
    console.error("Cron SLA Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}