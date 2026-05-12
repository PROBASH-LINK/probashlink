// ফাইল পাথ: src/app/api/cron/hq-reminder/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ==========================================
        // 🕐 1. Date Calculation (24h and 72h ago)
        // ==========================================
        const today = new Date();
        
        // 24 Hours Ago (1 Day)
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        const date24h = yesterday.toISOString().split('T')[0];

        // 72 Hours Ago (3 Days)
        const threeDaysAgo = new Date(today);
        threeDaysAgo.setDate(today.getDate() - 3);
        const date72h = threeDaysAgo.toISOString().split('T')[0];

        // ==========================================
        // 👥 2. Fetch Candidates pending for 24h or 72h
        // ==========================================
        // যারা Sent to HQ বা PASSED অবস্থায় আছে, কিন্তু কমিশন ক্লিয়ার হয়নি
        const { data: candidates, error } = await supabase
            .from('interview_list')
            .select('*')
            .in('result', ['Sent to HQ', 'PASSED'])
            .in('appointment_date', [date24h, date72h]);

        if (error) throw error;

        if (!candidates || candidates.length === 0) {
            return NextResponse.json({ success: true, message: "No candidates found for 24h or 72h reminder." });
        }

        // ==========================================
        // 🏢 3. Fetch Remote Staff & Team Leader Info
        // ==========================================
        const { data: remoteStaffs } = await supabase.from('remote_staff_list').select('full_name, team_leader').eq('status', 'Approved');
        const { data: mainStaffs } = await supabase.from('staff_list').select('name, phone').eq('on_ad', true);

        const staffMap: Record<string, string> = {};
        remoteStaffs?.forEach(s => { staffMap[s.full_name] = s.team_leader; });

        const phoneMap: Record<string, string> = {};
        mainStaffs?.forEach(s => { 
            let cleanPhone = s.phone?.replace(/\D/g, "") || "";
            if (cleanPhone.length === 11 && cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
            phoneMap[s.name] = cleanPhone; 
        });

        // ==========================================
        // 📲 4. Prepare and Send WhatsApp Messages
        // ==========================================
        const messagesToSend: any[] =[];

        candidates.forEach(candidate => {
            const teamLeaderName = staffMap[candidate.staff_ref];
            if (teamLeaderName) {
                const tlPhone = phoneMap[teamLeaderName];
                if (tlPhone) {
                    const hoursPassed = candidate.appointment_date === date24h ? "২৪" : "৭২";
                    
                    const msg = `🔔 *রিমাইন্ডার: কমিশন ক্লিয়ারেন্স (${hoursPassed} ঘণ্টা)* 🔔\n\nপ্রিয় টিম লিডার (*${teamLeaderName}*),\nআপনার রিমোট স্টাফ (*${candidate.staff_ref}*) গত *${candidate.appointment_date}* তারিখে নিচের ক্যান্ডিডেটকে অফিসে পাঠিয়েছিলেন।\n\n👤 *ক্যান্ডিডেট ইনফো:*\nনাম: ${candidate.name}\nপাসপোর্ট: ${candidate.passport || "N/A"}\nমোবাইল: ${candidate.mobile}\n\n💼 *কাজের বিবরণ:*\nট্রেড: ${candidate.job}\nদেশ: ${candidate.country}\n\n⚠️ *ম্যানেজমেন্ট নোটিশ:*\nএই ক্যান্ডিডেটের অফিসে আসার পর ইতিমধ্যে *${hoursPassed} ঘণ্টা* পার হয়ে গেছে। যদি ক্যান্ডিডেট সফলভাবে *মেডিকেল সম্পন্ন করে থাকে*, তবে অনুগ্রহ করে দ্রুত Admin-এর সাথে যোগাযোগ করে আপনার টিমের *কমিশনটি ক্লিয়ার* করার জন্য অনুরোধ করা হলো।\n\n- *AL ISLAH INT. RL-1628*`;

                    messagesToSend.push({ phone: tlPhone, message: msg });
                }
            }
        });

        const instanceId = 'instance165608';
        const token = 'u5vg1nipbiuzwz34'; 
        
        if (instanceId && token && messagesToSend.length > 0) {
            // 🎯 WhatsApp ব্লক ঠেকাতে প্রতি মেসেজে ৪০০ মিলি-সেকেন্ড গ্যাপ (Drip Feed)
            messagesToSend.forEach((msgData, idx) => {
                setTimeout(() => {
                    const formattedPhone = msgData.phone.startsWith('+') ? msgData.phone : `+${msgData.phone}`;
                    const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
                    
                    const params = new URLSearchParams();
                    params.append('token', token);
                    params.append('to', formattedPhone);
                    params.append('body', msgData.message);

                    fetch(apiUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: params.toString()
                    }).catch(err => console.error("Cron WA Error:", err));
                }, idx * 400); 
            });
        }

        return NextResponse.json({ 
            success: true, 
            message: `Sent ${messagesToSend.length} reminders for 24h/72h to Team Leaders.` 
        });

    } catch (error: any) {
        console.error("Reminder Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}