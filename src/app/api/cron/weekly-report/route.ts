// ফাইল পাথ: src/app/api/cron/weekly-report/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
    try {
        // ==========================================
        // 🕐 ১. সময়সীমা নির্ধারণ (বাংলাদেশ সময় অনুযায়ী গত ৭ দিন)
        // ==========================================
        const now = new Date();
        const endDateStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka' }).format(now);
        
        const sevenDaysAgoDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const startDateStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka' }).format(sevenDaysAgoDate);
        
        const sevenDaysAgoISO = sevenDaysAgoDate.toISOString();
        const sevenDaysAgoDateOnly = sevenDaysAgoISO.split('T')[0];

        // ==========================================
        // 👥 ২. সকল সক্রিয় স্টাফদের তালিকা আনা
        // ==========================================
        const { data: mainStaffs } = await supabase
            .from('staff_list')
            .select('name, username, phone')
            .eq('on_ad', true);

        const { data: remoteStaffs } = await supabase
            .from('remote_staff_list')
            .select('full_name, whatsapp_number')
            .ilike('status', '%approved%')
            .eq('on_ad', true);

        // ==========================================
        // 📊 ৩. গত ৭ দিনের কাজের ডেটা ফেচ করা
        // ==========================================
        // গত ৭ দিনে এন্ট্রি করা পাসপোর্ট ও মেডিকেল
        const { data: newPassports } = await supabase
            .from('passport_list')
            .select('staff, takamol_status, is_free_medical')
            .gte('date', sevenDaysAgoDateOnly);

        // গত ৭ দিনে ইস্যু হওয়া ভিসা বা ফ্লাইট
        const { data: flights } = await supabase
            .from('passport_list')
            .select('staff')
            .gte('visa_issued_date', sevenDaysAgoISO);

        // গত ৭ দিনে জেনারেট হওয়া কমিশন
        const { data: recentCosts } = await supabase
            .from('passport_costs')
            .select('passport_id, staff_commission')
            .gte('updated_at', sevenDaysAgoISO);

        // Cost এর সাথে Staff মেলানোর জন্য Passport Map তৈরি
        const costPassportIds = recentCosts?.map(c => c.passport_id) || [];
        let passportStaffMap: Record<number, string> = {};
        if (costPassportIds.length > 0) {
            const { data: cpData } = await supabase
                .from('passport_list')
                .select('id, staff')
                .in('id', costPassportIds);
            cpData?.forEach(p => { passportStaffMap[p.id] = p.staff; });
        }

        // ==========================================
        // ⚙️ ৪. স্টাফ ভিত্তিক এবং এজেন্সির সামগ্রিক হিসাব
        // ==========================================
        const staffMetrics: Record<string, { passports: number, flights: number, medicals: number, commission: number }> = {};

        const initStaff = (name: string) => {
            if (name && !staffMetrics[name]) {
                staffMetrics[name] = { passports: 0, flights: 0, medicals: 0, commission: 0 };
            }
        };

        mainStaffs?.forEach(s => initStaff(s.name || s.username));
        remoteStaffs?.forEach(s => initStaff(s.full_name));

        let totalAgencyPassports = 0;
        let totalAgencyMedicals = 0;
        let totalAgencyFlights = 0;
        let totalAgencyCommission = 0;

        // পাসপোর্ট ও মেডিকেল হিসাব
        newPassports?.forEach(p => {
            if (p.staff) {
                initStaff(p.staff);
                staffMetrics[p.staff].passports += 1;
                staffMetrics[p.staff].medicals += 1;
                totalAgencyPassports += 1;
                totalAgencyMedicals += 1;
            }
        });

        // ফ্লাইট হিসাব
        flights?.forEach(p => {
            if (p.staff) {
                initStaff(p.staff);
                staffMetrics[p.staff].flights += 1;
                totalAgencyFlights += 1;
            }
        });

        // কমিশন হিসাব
        recentCosts?.forEach(c => {
            const staffName = passportStaffMap[c.passport_id];
            const comm = c.staff_commission || 0;
            if (staffName) {
                initStaff(staffName);
                staffMetrics[staffName].commission += comm;
            }
            totalAgencyCommission += comm;
        });

        // ==========================================
        // 🏆 ৫. টপ পারফর্মার ও ফুল লিস্ট সাজানো
        // ==========================================
        const sortedStaffs = Object.keys(staffMetrics)
            .map(name => ({ name, ...staffMetrics[name] }))
            .sort((a, b) => {
                if (b.passports !== a.passports) return b.passports - a.passports;
                if (b.flights !== a.flights) return b.flights - a.flights;
                return b.commission - a.commission;
            });

        // টপ ৩ লিডারবোর্ড টেক্সট তৈরি
        const topPerformers = sortedStaffs.filter(s => s.passports > 0 || s.flights > 0);
        let top3Section = "";
        if (topPerformers.length > 0) {
            top3Section += `🏆 *এই সপ্তাহের সেরা পারফর্মার (Top 3):*\n`;
            if (topPerformers[0]) top3Section += `🥇 ১ম স্থান: *${topPerformers[0].name}* ➔ 🛂 ${topPerformers[0].passports} টি | ✈️ ${topPerformers[0].flights} টি\n`;
            if (topPerformers[1]) top3Section += `🥈 ২য় স্থান: *${topPerformers[1].name}* ➔ 🛂 ${topPerformers[1].passports} টি | ✈️ ${topPerformers[1].flights} টি\n`;
            if (topPerformers[2]) top3Section += `🥉 ৩য় স্থান: *${topPerformers[2].name}* ➔ 🛂 ${topPerformers[2].passports} টি | ✈️ ${topPerformers[2].flights} টি\n`;
        } else {
            top3Section += `🏆 *এই সপ্তাহের সেরা পারফর্মার:* কোনো এন্ট্রি পাওয়া যায়নি।\n`;
        }

        // সকল স্টাফদের সংক্ষিপ্ত পারফরম্যান্স তালিকা
        let staffListSection = "📋 *সকল স্টাফদের সাপ্তাহিক রিপোর্ট:*\n";
        sortedStaffs.forEach((staff, index) => {
            const badge = index === 0 && staff.passports > 0 ? "🥇" : index === 1 && staff.passports > 0 ? "🥈" : index === 2 && staff.passports > 0 ? "🥉" : "▫️";
            staffListSection += `${badge} *${staff.name}*: 🛂 ${staff.passports} | 🏥 ${staff.medicals} | ✈️ ${staff.flights} | 💰 ${staff.commission.toLocaleString()} ৳\n`;
        });

        // ==========================================
        // 💬 ৬. সম্পূর্ণ গ্রুপ মেসেজ তৈরি
        // ==========================================
        const groupWeeklyMessage = `📊 *সাপ্তাহিক পারফরম্যান্স ও লিডারবোর্ড রিপোর্ট* 📊\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*\n📅 *সময়কাল:* ${startDateStr} হতে ${endDateStr} (গত ৭ দিন)\n\n━━━━━━━━━━━━━━━━━━━━\n📈 *এজেন্সির সামগ্রিক কাজের হিসাব:*\n🛂 *মোট নতুন পাসপোর্ট:* ${totalAgencyPassports} টি\n🏥 *মোট মেডিকেল:* ${totalAgencyMedicals} টি\n✈️ *মোট ভিসা/ফ্লাইট:* ${totalAgencyFlights} টি\n💰 *মোট অর্জিত কমিশন:* ${totalAgencyCommission.toLocaleString()} ৳\n━━━━━━━━━━━━━━━━━━━━\n\n${top3Section}\n━━━━━━━━━━━━━━━━━━━━\n${staffListSection}\n━━━━━━━━━━━━━━━━━━━━\n💡 *ম্যানেজমেন্ট বার্তা:*\n"সকল স্টাফদের আন্তরিক ধন্যবাদ ও অভিনন্দন! যারা এই সপ্তাহে ভালো পারফর্ম করেছেন তাদের শুভকামনা, আর বাকিরা আগামী সপ্তাহে আরও ভালো টার্গেট নিয়ে কাজ শুরু করুন। আমরা আপনাদের পাশে আছি!"\n\n🏢 *AL ISLAH INT. (RL-1628)*`;

        // ==========================================
        // 🚀 ৭. শুধু WhatsApp গ্রুপে মেসেজ পাঠানো
        // ==========================================
        const instanceId = 'instance165313';
        const token = 'j4wmrhbthtv5m0w5';
        const targetGroup = '120363071218491589@g.us'; // আপনার নির্দিষ্ট গ্রুপ আইডি

        const waParams = new URLSearchParams();
        waParams.append('token', token);
        waParams.append('to', targetGroup);
        waParams.append('body', groupWeeklyMessage);

        const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: waParams.toString()
        });

        const waData = await waRes.json();

        return NextResponse.json({ 
            success: true, 
            message: "Weekly summary report sent to WhatsApp group successfully!", 
            ultramsg_response: waData 
        });

    } catch (error: any) {
        console.error("Weekly Report Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}