// ফাইল পাথ: src/app/api/cron/weekly-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ==========================================
        // 🕐 1. Time Frame Setup (Last 7 Days)
        // ==========================================
        const sevenDaysAgoDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const sevenDaysAgoStr = sevenDaysAgoDate.toISOString().split('T')[0];
        const sevenDaysAgoISO = sevenDaysAgoDate.toISOString();

        // ==========================================
        // 👥 2. Fetch All Active Staffs
        // ==========================================
        const { data: mainStaffs } = await supabase.from('staff_list').select('name, phone').eq('on_ad', true);
        const { data: remoteStaffs } = await supabase.from('remote_staff_list').select('full_name, whatsapp_number').ilike('status', '%approved%').eq('on_ad', true);

        // ==========================================
        // 📊 3. Fetch Data for Metrics
        // ==========================================
        // গত ৭ দিনে এন্ট্রি করা পাসপোর্ট ও মেডিকেল
        const { data: newPassports } = await supabase.from('passport_list')
            .select('staff, takamol_status, is_free_medical')
            .gte('date', sevenDaysAgoStr);

        // গত ৭ দিনে ইস্যু হওয়া ভিসা বা ডেলিভারি হওয়া ফ্লাইট
        const { data: flights } = await supabase.from('passport_list')
            .select('staff')
            .gte('visa_issued_date', sevenDaysAgoISO);

        // গত ৭ দিনে জেনারেট হওয়া কমিশন
        const { data: recentCosts } = await supabase.from('passport_costs')
            .select('passport_id, staff_commission')
            .gte('updated_at', sevenDaysAgoISO);

        // Cost এর সাথে Staff মেলানোর জন্য Passport Map তৈরি
        const costPassportIds = recentCosts?.map(c => c.passport_id) || [];
        let passportStaffMap: Record<number, string> = {};
        if (costPassportIds.length > 0) {
            const { data: cpData } = await supabase.from('passport_list').select('id, staff').in('id', costPassportIds);
            cpData?.forEach(p => { passportStaffMap[p.id] = p.staff; });
        }

        // ==========================================
        // ⚙️ 4. Calculate Staff Metrics
        // ==========================================
        const staffMetrics: Record<string, { passports: number, flights: number, medicals: number, commission: number, phone: string }> = {};

        const initStaff = (name: string, phone: string) => {
            if (!staffMetrics[name]) {
                let cleanPhone = phone?.replace(/\D/g, "") || "";
                if (cleanPhone.length === 11 && cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
                staffMetrics[name] = { passports: 0, flights: 0, medicals: 0, commission: 0, phone: cleanPhone };
            }
        };

        mainStaffs?.forEach(s => initStaff(s.name, s.phone));
        remoteStaffs?.forEach(s => initStaff(s.full_name, s.whatsapp_number));

        // Aggregate New Passports & Medicals
        newPassports?.forEach(p => {
            if (staffMetrics[p.staff]) {
                staffMetrics[p.staff].passports += 1;
                staffMetrics[p.staff].medicals += 1; // Assuming a medical/takamol process for every entry
            }
        });

        // Aggregate Flights
        flights?.forEach(p => {
            if (staffMetrics[p.staff]) {
                staffMetrics[p.staff].flights += 1;
            }
        });

        // Aggregate Commission
        recentCosts?.forEach(c => {
            const staffName = passportStaffMap[c.passport_id];
            if (staffName && staffMetrics[staffName]) {
                staffMetrics[staffName].commission += (c.staff_commission || 0);
            }
        });

        // ==========================================
        // 🏆 5. Generate Top 3 Leaderboard
        // ==========================================
        // স্টাফদের পাসপোর্ট এন্ট্রির ভিত্তিতে বড় থেকে ছোট সাজানো হচ্ছে
        const sortedStaffs = Object.keys(staffMetrics)
            .map(name => ({ name, ...staffMetrics[name] }))
            .filter(staff => staff.passports > 0) // যাদের অন্তত ১টা এন্ট্রি আছে তাদেরকেই লিস্টে রাখবো
            .sort((a, b) => b.passports - a.passports); // Descending order

        let leaderboardMsg = "";
        if (sortedStaffs.length > 0) {
            leaderboardMsg += `\n\n🏆 *এই সপ্তাহের সেরা পারফর্মার (Top 3):*\n`;
            if (sortedStaffs[0]) leaderboardMsg += `🥇 ১ম স্থান: ${sortedStaffs[0].name} - ${sortedStaffs[0].passports} টি পাসপোর্ট\n`;
            if (sortedStaffs[1]) leaderboardMsg += `🥈 ২য় স্থান: ${sortedStaffs[1].name} - ${sortedStaffs[1].passports} টি পাসপোর্ট\n`;
            if (sortedStaffs[2]) leaderboardMsg += `🥉 ৩য় স্থান: ${sortedStaffs[2].name} - ${sortedStaffs[2].passports} টি পাসপোর্ট\n`;
        }

        // ==========================================
        // 📲 6. Build and Send WhatsApp Messages (Drip Feed)
        // ==========================================
        const messagesToSend: any[] = [];

        Object.keys(staffMetrics).forEach(staffName => {
            const metrics = staffMetrics[staffName];
            if (metrics.phone) {
                
                // 🎯 ডাইনামিক মোটিভেশনাল মেসেজ
                let motivationMsg = "";
                if (metrics.passports === 0) {
                    motivationMsg = `"এই সপ্তাহে আপনার কোনো পাসপোর্ট এন্ট্রি হয়নি! দয়া করে কাজে আরও মনোযোগ দিন। আগামী সপ্তাহে যেন একটি ভালো টার্গেট অ্যাচিভ করতে পারেন, সেই লক্ষ্যে এখন থেকেই কাজ শুরু করুন। আমরা আপনার পাশে আছি!"`;
                } else {
                    motivationMsg = `"অসাধারণ কাজ করেছেন! তবে সাফল্য এখানেই থেমে থাকলে চলবে না। আপনি আরও মনোযোগ দিয়ে কাজ করুন। আগামী সপ্তাহে যেন এই সপ্তাহের চেয়েও বেশি পাসপোর্ট এন্ট্রি করতে পারেন, সেই টার্গেট নিয়ে বেশি বেশি কাজ করুন। বেস্ট অফ লাক!"`;
                }

                const msg = `🌟 *সাপ্তাহিক পারফরম্যান্স রিপোর্ট* 🌟\n\n👤 *স্টাফ:* ${staffName}\n📅 *সময়কাল:* গত ৭ দিন\n\n📊 *আপনার এই সপ্তাহের কাজের হিসাব:*\n🛂 *নতুন পাসপোর্ট এন্ট্রি:* ${metrics.passports} টি\n🏥 *মোট মেডিকেল:* ${metrics.medicals} টি\n✈️ *মোট ফ্লাইট/ভিসা ইস্যু:* ${metrics.flights} টি\n💰 *মোট কমিশন ইনকাম:* ${metrics.commission.toLocaleString()} ৳${leaderboardMsg}\n\n💡 *ম্যানেজমেন্ট মেসেজ:*\n${motivationMsg}\n\n🏢 *AL ISLAH INT. RL-1628*`;
                
                messagesToSend.push({ phone: metrics.phone, message: msg });
            }
        });

        // 🚀 স্ক্রিনশটের ছবিতে দেওয়া UltraMsg API Credentials
        const instanceId = 'instance165313';
        const token = 'j4wmrhbthtv5m0w5'; 
        
        if (instanceId && token && messagesToSend.length > 0) {
            // 🎯 WhatsApp ব্লক ঠেকাতে প্রতি মেসেজে ৪০০ মিলি-সেকেন্ড গ্যাপ
            for (const msgData of messagesToSend) {
                const formattedPhone = msgData.phone.startsWith('+') ? msgData.phone : `+${msgData.phone}`;
                const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
                
                const params = new URLSearchParams();
                params.append('token', token);
                params.append('to', formattedPhone);
                params.append('body', msgData.message);

                try {
                    await fetch(apiUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: params.toString()
                    });
                } catch (err) {
                    console.error("Cron WA Error:", err);
                }

                // 400ms delay per message
                await new Promise(resolve => setTimeout(resolve, 400));
            }
        }

        return NextResponse.json({ 
            success: true, 
            message: `Weekly reports with Leaderboard dispatched successfully to ${messagesToSend.length} staffs.` 
        });

    } catch (error: any) {
        console.error("Weekly Report Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}