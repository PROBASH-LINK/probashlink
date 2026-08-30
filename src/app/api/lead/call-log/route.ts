// ফাইল পাথ: src/app/api/lead/call-log/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// 🚀 লিড সার্ভিসের UltraMsg ক্রেডেনশিয়াল
const instanceId = 'instance165608';
const token = 'u5vg1nipbiuzwz34';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { 
      lead_id, 
      staff_username, 
      call_status, 
      duration_seconds, 
      next_followup_date, 
      notes,
      visit_date 
    } = body;

    const { data: lead } = await supabase
      .from('leads')
      .select('*')
      .eq('id', lead_id)
      .single();

    if (!lead) return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });

    if (['Interested', 'Follow Up', 'In Discussion'].includes(call_status) && !next_followup_date) {
      return NextResponse.json({ 
        success: false, 
        error: "Interested বা Follow Up স্ট্যাটাস দেওয়ার জন্য Next Follow-up Date প্রদান করা বাধ্যতামূলক।" 
      }, { status: 400 });
    }

    const { data: staff } = await supabase
      .from('staff_list')
      .select('*')
      .eq('username', staff_username)
      .maybeSingle();

    const staffName = staff?.name || staff_username;
    const staffPhone = staff?.phone || "01964716016";

    let staffWa = staffPhone.replace(/\D/g, "");
    if (staffWa.startsWith("0")) staffWa = "88" + staffWa;

    let clientWa = lead.mobile.replace(/\D/g, "");
    if (clientWa.startsWith("0")) clientWa = "88" + clientWa;

    // ফেক কল ডিটেকশন (< ১৫ সেকেন্ডে বাতিল হলে রি-অ্যাসাইন)
    if ((duration_seconds || 0) < 15 && ['Not Interested', 'Cancelled'].includes(call_status)) {
      const { data: otherStaffs } = await supabase
        .from('staff_list')
        .select('*')
        .eq('on_ad', true)
        .neq('username', staff_username)
        .limit(1);

      if (otherStaffs && otherStaffs.length > 0) {
        const newStaff = otherStaffs[0];
        
        await supabase.from('leads').update({
          assigned_to: newStaff.username,
          status: 'New',
          notes: `[Auto-Reassigned: Short call (<15s) by ${staff_username}]`
        }).eq('id', lead.id);

        let newStaffPhone = newStaff.phone.replace(/\D/g, "");
        if (newStaffPhone.startsWith("01")) newStaffPhone = "88" + newStaffPhone;

        const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${lead.id}&u=${newStaff.username}&key=alislah_auth_1628`;
        const alertMsg = `🚨 *নতুন রি-অ্যাসাইন লিড!*\n\n👤 *নাম:* ${lead.name}\n📱 *মোবাইল:* ${lead.mobile}\n🌍 *দেশ:* ${lead.target_country}\n\n🔗 *কল করতে ক্লিক করুন:*\n${magicLink}`;

        const waParams = new URLSearchParams();
        waParams.append('token', token);
        waParams.append('to', `${newStaffPhone}@c.us`);
        waParams.append('body', alertMsg);

        await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: waParams.toString()
        });

        return NextResponse.json({ 
          success: true, 
          message: "কল ডিউরেশন কম হওয়ায় লিডটি অন্য স্টাফের কাছে সফলভাবে রি-অ্যাসাইন করা হয়েছে।" 
        });
      }
    }

    // কল লগ ইনসার্ট
    await supabase.from('lead_call_logs').insert({
      lead_id,
      staff_username,
      call_status,
      duration_seconds: duration_seconds || 0,
      notes: notes || ''
    });

    await supabase.from('leads').update({
      status: call_status,
      next_followup_date: next_followup_date || null,
      visit_date: visit_date || null,
      updated_at: new Date().toISOString()
    }).eq('id', lead_id);

    // 📲 নো-অ্যানসার লিড রিকভারি মেসেজে স্টাফের নাম + ফোন নম্বর
    const successfulStatuses = ['Interested', 'Talked Successfully', 'Will Visit Office'];
    
    if (!successfulStatuses.includes(call_status)) {
      const recoveryMsg = `আসসালামু আলাইকুম *${lead.name}* ভাই,\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)* থেকে আপনার ভিসা আবেদনের বিষয়ে কল করা হয়েছিল, কিন্তু আপনাকে ফোনে পাওয়া যায়নি।\n\n👤 *আপনার কনসালট্যান্ট:* ${staffName}\n📞 *মোবাইল / WhatsApp:* ${staffPhone}\n\nসরাসরি WhatsApp-এ কথা বলতে নিচের লিংকে ক্লিক করুন:\n👉 https://wa.me/${staffWa}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${staffName}, আমি ফ্রি আছি। ভিসার বিষয়ে কথা বলতে চাই।`)}`;

      const waParams = new URLSearchParams();
      waParams.append('token', token);
      waParams.append('to', `${clientWa}@c.us`);
      waParams.append('body', recoveryMsg);

      fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: waParams.toString()
      }).catch(err => console.error("Missed Call Recovery Error:", err));
    }

    // এনপিএস সার্ভে
    if (successfulStatuses.includes(call_status)) {
      const npsMsg = `আসসালামু আলাইকুম *${lead.name}*!\nআমাদের কনসালট্যান্ট *${staffName}* (📞 ${staffPhone}) কি আপনাকে সঠিকভাবে তথ্য দিতে পেরেছেন?\n\nআপনার অভিজ্ঞতা কেমন ছিল?\n⭐⭐⭐ ৩ স্টার (খুব ভালো)\n⭐⭐ ২ স্টার (মোটামুটি)\n⭐ ১ স্টার (খারাপ)\n\n(অনুগ্রহ করে ১, ২ বা ৩ লিখে জানান)`;

      const waParams = new URLSearchParams();
      waParams.append('token', token);
      waParams.append('to', `${clientWa}@c.us`);
      waParams.append('body', npsMsg);

      fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: waParams.toString()
      }).catch(err => console.error("NPS WA Error:", err));
    }

    return NextResponse.json({ success: true, message: "Call log and automation processed successfully!" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}