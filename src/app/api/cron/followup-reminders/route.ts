import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const INSTANCE_ID = 'instance165608';
const TOKEN = 'u5vg1nipbiuzwz34';

const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const payload = { token: TOKEN, to: phone, body: text };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
    } catch(e) {
        console.error("WhatsApp Send Error:", e);
    }
};

export async function GET() {
    try {
        const today = new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" });
        const todayDateString = new Date(today).toISOString().split('T')[0];

        const { data: leads, error } = await supabase
            .from('leads')
            .select('id, name, mobile, assigned_to')
            .eq('next_followup_date', todayDateString);

        if (error || !leads || leads.length === 0) {
            return NextResponse.json({ success: true, message: "No follow-ups scheduled for today." });
        }

        const { data: callLogs } = await supabase
            .from('lead_call_logs')
            .select('lead_id, note')
            .in('lead_id', leads.map(l => l.id))
            .order('created_at', { ascending: false });

        const staffUsernames = [...new Set(leads.map(l => l.assigned_to))];
        const { data: staffList } = await supabase
            .from('staff_list')
            .select('username, name, phone')
            .in('username', staffUsernames);

        let sentCount = 0;

        for (const lead of leads) {
            const staff = staffList?.find(s => s.username === lead.assigned_to);
            if (staff && staff.phone) {
                let phone = staff.phone.replace(/\D/g, '');
                if (phone.length === 11 && phone.startsWith('01')) phone = '88' + phone;

                const lastNote = callLogs?.find(c => c.lead_id === lead.id)?.note || "কোনো নোট নেই";
                const maskedClientPhone = lead.mobile ? lead.mobile.slice(0, 4) + "***" + lead.mobile.slice(-4) : "N/A";
                
                // 🚀 Updated Magic Link URL
                const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${lead.id}&u=${staff.username}&key=alislah_auth_1628`;

                const message = `🔔 *Follow-up Reminder!*\n\nপ্রিয় *${staff.name}*,\nআপনার আজকে একটি গুরুত্বপূর্ণ ফলো-আপ কল করার কথা রয়েছে।\n\n👤 ক্লায়েন্টের নাম: ${lead.name}\n📱 মোবাইল নম্বর: ${maskedClientPhone}\n📝 আগের কথা: _"${lastNote}"_\n\n🔗 *কল করতে এবং আপডেট দিতে নিচের লিংকে ক্লিক করুন:*\n${magicLink}`;

                await sendUltraMsgText("+" + phone, message);
                sentCount++;
            }
        }

        return NextResponse.json({ success: true, message: `Successfully sent ${sentCount} follow-up reminders.` });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}