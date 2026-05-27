// ফাইল পাথ: src/app/api/cron/daily-red-alert/route.ts

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ==========================================
        // 👥 1. Fetch ONLY Main Active Staffs (শুধু মেইন স্টাফ)
        // ==========================================
        const { data: mainStaffs } = await supabase.from('staff_list').select('name, phone').eq('on_ad', true);

        const allStaffs: { name: string, phone: string }[] = [];

        if (mainStaffs) {
            mainStaffs.forEach(s => allStaffs.push({ name: s.name, phone: s.phone }));
        }

        if (allStaffs.length === 0) {
            return NextResponse.json({ message: "No active main staff found." });
        }

        // ==========================================
        // 📲 2. API Credentials & Message Loop
        // ==========================================
        // 🚀 আপনার দেওয়া নতুন UltraMsg API
        const instanceId = 'instance165608';
        const token = 'u5vg1nipbiuzwz34'; 
        let sentCount = 0;

        for (const staff of allStaffs) {
            if (!staff.phone) continue;

            let cleanPhone = staff.phone.replace(/\D/g, "");
            if (cleanPhone.length === 11 && cleanPhone.startsWith("01")) {
                cleanPhone = "88" + cleanPhone;
            }
            const formattedPhone = cleanPhone.startsWith('+') ? cleanPhone : `+${cleanPhone}`;

            // 🎯 কঠোর রেড এলার্ট মেসেজ
            const msg = `🚨 *RED ALERT - কঠোর নির্দেশনা* 🚨\n\nস্টাফ: *${staff.name}*\n\nবিগত ২৪ ঘণ্টায় আপনাকে যতগুলো নতুন লিড দেওয়া হয়েছে, অবিলম্বে তার সর্বশেষ কাজের আপডেট জেনারেল ম্যানেজার (GM) মহোদয়ের কাছে রিপোর্ট করার জন্য কঠোরভাবে নির্দেশ দেওয়া হচ্ছে।\n\n⚠️ *সতর্কতা:* কাজে কোনো ধরণের অবহেলা বা বিলম্ব কোনোভাবেই গ্রহণযোগ্য নয়! আজকের মধ্যেই রিপোর্ট জমা নিশ্চিত করুন।\n\n- *ম্যানেজমেন্ট*\n🏢 AL ISLAH INT. RL-1628`;

            const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
            const params = new URLSearchParams();
            params.append('token', token);
            params.append('to', formattedPhone);
            params.append('body', msg);

            try {
                await fetch(apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: params.toString()
                });
                sentCount++;
            } catch (err) {
                console.error("Red Alert WA Error:", err);
            }

            // 🎯 WhatsApp ব্লক ঠেকাতে প্রতি মেসেজে ৪০০ মিলি-সেকেন্ড গ্যাপ
            await new Promise(resolve => setTimeout(resolve, 400));
        }

        return NextResponse.json({ 
            success: true, 
            message: `Red alert messages sent successfully to ${sentCount} main staffs.` 
        });

    } catch (error: any) {
        console.error("Red Alert Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}