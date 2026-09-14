// ফাইল পাথ: src/app/api/lead/reassign-sla/route.ts
export { GET } from '@/app/api/cron/reassign-sla/route';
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

    // ১. বাংলাদেশ সময় অনুযায়ী আজকের শুরু (00:00 BDT)
    const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    const utcStartIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

    // ২. আজকের সমস্ত 'New' লিড ফেচ করা
    const { data: allNewLeads, error: leadErr } = await supabase
      .from('leads')
      .select('*')
      .eq('status', 'New');

    if (leadErr) throw new Error(`Leads query error: ${leadErr.message}`);

    // JavaScript-এ নিখুঁতভাবে ২০ মিনিট পার হওয়া লিড ফিল্টার করা
    const expiredLeads = (allNewLeads || []).filter(lead => {
      const leadTime = new Date(lead.created_at).getTime();
      const minsDiff = (nowTime - leadTime) / (1000 * 60);
      return minsDiff >= 20;
    });

    if (expiredLeads.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No expired SLA leads found at this minute.",
        totalNewLeads: allNewLeads?.length || 0,
        expiredCount: 0
      });
    }

    // ৩. অন-অ্যাড সক্রিয় স্টাফদের তালিকা
    const { data: allStaffs, error: staffErr } = await supabase
      .from('staff_list')
      .select('id, name, username, phone, on_ad, admin')
      .order('id', { ascending: true });

    if (staffErr || !allStaffs || allStaffs.length === 0) {
      throw new Error("No staff found in staff_list.");
    }

    // ৪. আজকের সমস্ত লিড ফেচ
    const { data: todayLeads } = await supabase
      .from('leads')
      .select('id, assigned_to, status, created_at')
      .gte('created_at', utcStartIso);

    const reassignmentLogs: any[] = [];
    let reassignedCount = 0;

    for (const lead of expiredLeads) {
      const currentAssignedLower = (lead.assigned_to || '').toLowerCase().trim();

      // বর্তমান স্টাফ বাদে অন্য সক্রিয় স্টাফ ফিল্টার
      let candidateStaffs = allStaffs.filter(s => {
        const uLower = (s.username || '').toLowerCase().trim();
        const nLower = (s.name || '').toLowerCase().trim();
        return uLower !== currentAssignedLower && nLower !== currentAssignedLower && s.on_ad === true;
      });

      // ব্যাকআপ: যদি on_ad চালু অন্য কেউ না থাকে
      if (candidateStaffs.length === 0) {
        candidateStaffs = allStaffs.filter(s => {
          const uLower = (s.username || '').toLowerCase().trim();
          const nLower = (s.name || '').toLowerCase().trim();
          return uLower !== currentAssignedLower && nLower !== currentAssignedLower;
        });
      }

      if (candidateStaffs.length === 0) {
        reassignmentLogs.push({ leadId: lead.id, skipped: true, reason: "No other staff available." });
        continue;
      }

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

      eligiblePool.sort((a, b) => a.uncalledCount - b.uncalledCount);
      const newStaff = eligiblePool[0];

      const newUsername = newStaff.username || newStaff.name;
      const newPhone = newStaff.phone || "";
      const staffWorkspace = (newStaff.admin && newStaff.admin !== "ALL") ? newStaff.admin : (lead.admin || "AL ISLAH INT");

      // ৫. ডাটাবেসে লিড আপডেট ও নতুন ২০ মিনিটের টাইমস্ট্যাম্প রিসেট
      const { error: updateError } = await supabase
        .from('leads')
        .update({
          assigned_to: newUsername,
          created_at: new Date().toISOString(),
          status: 'New',
          notes: `[Auto-SLA Reassigned from ${lead.assigned_to}]`
        })
        .eq('id', lead.id);

      if (updateError) {
        reassignmentLogs.push({ leadId: lead.id, error: updateError.message });
        continue;
      }

      reassignedCount++;

      // ৬. নতুন স্টাফের আজকের লিড নম্বর
      const { count: dailyLeadCount } = await supabase
        .from('leads')
        .select('id', { count: 'exact' })
        .eq('assigned_to', newUsername)
        .gte('created_at', utcStartIso);

      const currentLeadNumber = (dailyLeadCount || 1).toString().padStart(2, '0');

      // 📲 ৭. নতুন স্টাফের WhatsApp-এ মেসেজ পাঠানো
      let waStatus = "No phone found";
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

        try {
          const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: waStaffParams.toString()
          });
          const waData = await waRes.json();
          waStatus = waData.sent === 'true' || waData.message === 'ok' ? 'Sent successfully' : JSON.stringify(waData);
        } catch (e: any) {
          waStatus = `WA Error: ${e.message}`;
        }
      }

      reassignmentLogs.push({
        leadId: lead.id,
        clientName: lead.name,
        fromStaff: lead.assigned_to,
        toStaff: newUsername,
        leadNumber: currentLeadNumber,
        waNotification: waStatus
      });
    }

    return NextResponse.json({
      success: true,
      message: `Reassigned ${reassignedCount} SLA expired leads.`,
      reassignedCount,
      logs: reassignmentLogs
    });

  } catch (error: any) {
    console.error("Cron SLA Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}