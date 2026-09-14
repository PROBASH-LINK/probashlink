import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const INSTANCE_ID = 'instance165608';
const TOKEN = 'u5vg1nipbiuzwz34';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const targetLeadId = searchParams.get('lead_id');
    const nowTime = Date.now();

    const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    const utcStartIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

    let expiredLeads: any[] = [];

    if (targetLeadId) {
      const { data: specificLead, error: sErr } = await supabase
        .from('leads')
        .select('*')
        .eq('id', targetLeadId)
        .maybeSingle();

      if (sErr) throw new Error(`Target lead error: ${sErr.message}`);
      if (specificLead && specificLead.status === 'New') {
        expiredLeads = [specificLead];
      }
    } else {
      const { data: allNewLeads, error: leadErr } = await supabase
        .from('leads')
        .select('*')
        .eq('status', 'New');

      if (leadErr) throw new Error(`Leads query error: ${leadErr.message}`);

      // 🚀 আপডেট: ২০ মিনিট থেকে বাড়িয়ে ৩০ মিনিট করা হয়েছে
      expiredLeads = (allNewLeads || []).filter((lead) => {
        const leadTime = new Date(lead.created_at).getTime();
        const minsDiff = (nowTime - leadTime) / (1000 * 60);
        return minsDiff >= 30;
      });
    }

    if (expiredLeads.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No expired SLA leads to reassign.',
        reassignedCount: 0,
      });
    }

    const { data: allStaffs, error: staffErr } = await supabase
      .from('staff_list')
      .select('id, name, username, phone, on_ad, admin')
      .order('id', { ascending: true });

    if (staffErr || !allStaffs || allStaffs.length === 0) {
      throw new Error('No staff found in staff_list.');
    }

    const { data: todayLeads } = await supabase
      .from('leads')
      .select('id, assigned_to, status, created_at')
      .gte('created_at', utcStartIso);

    const reassignmentLogs: any[] = [];
    let reassignedCount = 0;

    for (const lead of expiredLeads) {
      const currentAssignedLower = (lead.assigned_to || '').toLowerCase().trim();

      let candidateStaffs = allStaffs.filter((s) => {
        const uLower = (s.username || '').toLowerCase().trim();
        const nLower = (s.name || '').toLowerCase().trim();
        return uLower !== currentAssignedLower && nLower !== currentAssignedLower && s.on_ad === true;
      });

      if (candidateStaffs.length === 0) {
        candidateStaffs = allStaffs.filter((s) => {
          const uLower = (s.username || '').toLowerCase().trim();
          const nLower = (s.name || '').toLowerCase().trim();
          return uLower !== currentAssignedLower && nLower !== currentAssignedLower;
        });
      }

      if (candidateStaffs.length === 0) {
        reassignmentLogs.push({ leadId: lead.id, skipped: true, reason: 'No other staff available.' });
        continue;
      }

      const evaluated = candidateStaffs.map((staff) => {
        const uLower = (staff.username || '').toLowerCase().trim();
        const nLower = (staff.name || '').toLowerCase().trim();

        const myTodayLeads = (todayLeads || []).filter((l) => {
          const aLower = (l.assigned_to || '').toLowerCase().trim();
          return aLower === uLower || aLower === nLower;
        });

        const uncalledCount = myTodayLeads.filter((l) => l.status === 'New').length;
        // 🚀 আপডেট: ডেইলি ১৫০ লিডের ক্যাপ (৫০ থেকে ১৫০ করা হয়েছে)
        const isCapExceeded = myTodayLeads.length >= 150;
        const isBlocked = uncalledCount >= 5;

        return {
          ...staff,
          uncalledCount,
          totalToday: myTodayLeads.length,
          isEligible: !isCapExceeded && !isBlocked,
        };
      });

      let eligiblePool = evaluated.filter((s) => s.isEligible);
      if (eligiblePool.length === 0) eligiblePool = evaluated.filter((s) => !s.isCapExceeded);
      if (eligiblePool.length === 0) eligiblePool = evaluated;

      eligiblePool.sort((a, b) => a.uncalledCount - b.uncalledCount);
      const newStaff = eligiblePool[0];

      const newUsername = newStaff.username || newStaff.name;
      const newPhone = newStaff.phone || '';
      const previousStaff = lead.assigned_to || 'Unknown';
      const staffWorkspace = (newStaff.admin && newStaff.admin !== 'ALL') ? newStaff.admin : (lead.admin || 'AL ISLAH INT');

      const auditNote = `[SLA Reset: Reassigned from ${previousStaff} to ${newUsername}]`;
      const updatedNotes = lead.notes ? `${lead.notes}\n${auditNote}` : auditNote;

      const resetTimestamp = new Date().toISOString();

      const { error: updateError } = await supabase
        .from('leads')
        .update({
          assigned_to: newUsername,
          created_at: resetTimestamp, // ৩০ মিনিটের ঘড়ি শূন্য থেকে চালু
          status: 'New',
          notes: updatedNotes,
        })
        .eq('id', lead.id);

      if (updateError) {
        reassignmentLogs.push({ leadId: lead.id, error: updateError.message });
        continue;
      }

      await supabase.from('lead_call_logs').insert({
        lead_id: lead.id,
        staff_username: 'SYSTEM',
        call_status: 'SLA Reassigned',
        duration_seconds: 0,
        note: `30-min SLA breached by ${previousStaff}. Reassigned to ${newUsername}. SLA clock reset.`,
      });

      reassignedCount++;

      const { count: dailyLeadCount } = await supabase
        .from('leads')
        .select('id', { count: 'exact' })
        .eq('assigned_to', newUsername)
        .gte('created_at', utcStartIso);

      const currentLeadNumber = (dailyLeadCount || 1).toString().padStart(2, '0');

      let waStatus = 'No phone found';
      if (newPhone) {
        let staffPhoneForApi = newPhone.replace(/\D/g, '');
        if (staffPhoneForApi.startsWith('01')) staffPhoneForApi = '88' + staffPhoneForApi;

        const cleanMobile = (lead.mobile || '').replace(/\D/g, '');
        const maskedMobile = cleanMobile.length === 11
          ? cleanMobile.slice(0, 5) + '***' + cleanMobile.slice(-3)
          : cleanMobile;

        const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${lead.id}&u=${newUsername}&key=alislah_auth_1628`;
        // 🚀 মেসেজে ৩০ মিনিট সময় উল্লেখ
        const staffMessage = `⚡ *নতুন রি-অ্যাসাইন লিড (SLA Reset)*\n🎯 আজকের লিড নং: ${currentLeadNumber}\n‼️ দ্রুত কল করুন (৩০ মিনিট সময়)\n\n👤 ক্লায়েন্টের নাম: ${lead.name}\n📱 মোবাইল নম্বর: ${maskedMobile}\n🌍 গন্তব্য দেশ: ${lead.target_country || 'Saudi Arabia'}\n🏢 অফিস: ${staffWorkspace}\n\n🔗 *কল করতে ও আপডেট দিতে ক্লিক করুন:*\n${magicLink}`;

        const waStaffParams = new URLSearchParams();
        waStaffParams.append('token', TOKEN);
        waStaffParams.append('to', `${staffPhoneForApi}@c.us`);
        waStaffParams.append('body', staffMessage);

        try {
          const waRes = await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: waStaffParams.toString(),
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
        fromStaff: previousStaff,
        toStaff: newUsername,
        leadNumber: currentLeadNumber,
        waNotification: waStatus,
      });
    }

    return NextResponse.json({
      success: true,
      message: `Successfully reassigned ${reassignedCount} SLA expired leads.`,
      reassignedCount,
      logs: reassignmentLogs,
    });
  } catch (error: any) {
    console.error('Cron SLA Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}