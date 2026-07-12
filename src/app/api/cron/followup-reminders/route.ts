import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const INSTANCE_ID = 'instance165608';
const TOKEN = 'u5vg1nipbiuzwz34';

// 🟢 UltraMsg দিয়ে ছবিসহ মেসেজ পাঠানোর ফাংশন
const sendUltraMsgImage = async (phone: string, caption: string, imageUrl: string) => {
    try {
        const payload = { 
            token: TOKEN, 
            to: phone, 
            image: imageUrl, 
            caption: caption 
        };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/image`, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify(payload) 
        });
    } catch(e) {
        console.error("WhatsApp Send Error:", e);
    }
};

export async function GET() {
    try {
        // ১. আজকের তারিখ (বাংলাদেশ সময় অনুযায়ী)
        const today = new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" });
        const todayDateString = new Date(today).toISOString().split('T')[0];

        // ২. যাদের আজকে Follow-up আছে, সেই লিডগুলো বের করা
        const { data: leads, error } = await supabase
            .from('leads')
            .select('id, name, mobile, assigned_to')
            .eq('next_followup_date', todayDateString);

        if (error || !leads || leads.length === 0) {
            return NextResponse.json({ success: true, message: "No follow-ups scheduled for today." });
        }

        // ৩. লিডগুলোর লাস্ট কলের তথ্য (Last Interaction) বের করা
        const { data: callLogs } = await supabase
            .from('lead_call_logs')
            .select('lead_id, note, call_status')
            .in('lead_id', leads.map(l => l.id))
            .order('created_at', { ascending: false });

        // ৪. লিডগুলোকে স্টাফ অনুযায়ী গ্রুপ করা (যাতে এক স্টাফের সব লিড এক মেসেজে যায়)
        const staffLeads: any = {};
        leads.forEach(lead => {
            if (!staffLeads[lead.assigned_to]) {
                staffLeads[lead.assigned_to] = [];
            }
            staffLeads[lead.assigned_to].push(lead);
        });

        // ৫. স্টাফদের ডাটাবেজ থেকে নাম্বার ও নাম নিয়ে আসা
        const staffUsernames = Object.keys(staffLeads);
        const { data: staffList } = await supabase
            .from('staff_list')
            .select('username, name, phone')
            .in('username', staffUsernames);

        let sentCount = 0;
        
        // 🟢 মেসেজের সাথে যে ছবিটি যাবে তার লিংক (আপনি চাইলে এখানে আপনার কোম্পানির কোনো ব্যানার লিংক দিতে পারেন)
        const BANNER_IMAGE_URL = "https://images.unsplash.com/photo-1552664730-d307ca884978?q=80&w=800&auto=format&fit=crop"; 

        // ৬. প্রত্যেক স্টাফের জন্য আলাদা মেসেজ রেডি করে পাঠানো
        for (const username of staffUsernames) {
            const staff = staffList?.find(s => s.username === username);
            if (staff && staff.phone) {
                let phone = staff.phone.replace(/\D/g, '');
                if (phone.length === 11 && phone.startsWith('01')) phone = '88' + phone;

                const myLeads = staffLeads[username];
                
                // 🟢 মেসেজের হেডার
                let message = `🎯 *আপনার আজকের ফলো-আপ টার্গেট* 🎯\n\nপ্রিয় *${staff.name}*, আজকে আপনার *${myLeads.length} টি* ফলো-আপ শিডিউল করা আছে।\n\n`;

                // 🟢 লিডগুলোর লিস্ট
                myLeads.forEach((lead: any, index: number) => {
                    const logs = callLogs?.filter(c => c.lead_id === lead.id) || [];
                    const lastLog = logs.length > 0 ? logs[0] : null;
                    const lastInteraction = lastLog ? `${lastLog.call_status} (${lastLog.note || "No note"})` : "কোনো কথা হয়নি";
                    
                    const maskedClientPhone = lead.mobile ? lead.mobile.slice(0, 4) + "***" + lead.mobile.slice(-4) : "N/A";
                    
                    // ম্যাজিক লিংক এখন নতুন "Follow-ups" পেজে নিয়ে যাবে
                    const magicLink = `https://www.alislahint.com/management/dashboard/follow-ups?action=call&id=${lead.id}&u=${staff.username}&key=alislah_auth_1628`;

                    message += `*${index + 1}. 👤 ${lead.name}*\n📱 ${maskedClientPhone}\n📝 গত কল: _${lastInteraction}_\n🔗 কল করুন: ${magicLink}\n\n`;
                });

                // 🟢 মেসেজের ফুটার
                message += `*‼️ সবার সাথে দ্রুত যোগাযোগ করে সিস্টেম আপডেট করুন।*`;

                // 🟢 ছবিসহ মেসেজ পাঠানো
                await sendUltraMsgImage("+" + phone, message, BANNER_IMAGE_URL);
                sentCount++;
            }
        }

        return NextResponse.json({ success: true, message: `Successfully sent daily reports to ${sentCount} staffs.` });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}