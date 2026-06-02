// ফাইল পাথ: src/app/api/cron/manpower-update/route.ts

import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const INSTANCE_ID = 'instance165313';
const TOKEN = 'j4wmrhbthtv5m0w5';

const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const payload = { token: TOKEN, to: phone, body: text };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
    } catch(e) {
        console.error("WA Send Error:", e);
    }
};

export async function GET() {
    const debugLogs: any[] = []; 

    try {
        const now = Date.now();
        debugLogs.push("Running Manpower Update Logic (9 AM Schedule)...");

        // ডাটাবেস থেকে শুধু ইস্যু হওয়া ভিসাগুলো আনা হচ্ছে
        const { data: manpowerPassports } = await supabase
            .from('passport_list')
            .select('name, passport_no, processing_office, visa_issued_date')
            .eq('is_in_visa_excel', true)
            .eq('is_pp_received', false)
            .eq('visa_submission_status', 'ISSUE VISA')
            .not('visa_issued_date', 'is', null);

        if (manpowerPassports) {
            const alIslahList: any[] = [];
            const rezaVaiList: any[] = [];

            manpowerPassports.forEach(p => {
                const daysPassed = Math.floor((now - new Date(p.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                // 🚀 প্রতি ৩ দিন (৭২ ঘণ্টা) পর পর মেসেজ যাবে
                if (daysPassed > 0 && daysPassed % 3 === 0) { 
                    if (p.processing_office === 'AL ISLAH INT') alIslahList.push({ ...p, days: daysPassed });
                    if (p.processing_office === 'REZA VAI') rezaVaiList.push({ ...p, days: daysPassed });
                }
            });

            // মেসেজ পাঠানোর ফাংশন
            const sendManpowerMsg = async (officeName: string, list: any[], phone: string) => {
                if (list.length > 0) {
                    let msg = `⚠️ *ম্যানপাওয়ার আপডেট (${officeName})*\n\nনিচের পাসপোর্টগুলোর ভিসা হওয়ার অনেক দিন পার হয়েছে। দয়া করে দ্রুত ম্যানপাওয়ারের ব্যবস্থা করুন:\n\n`;
                    list.forEach(p => {
                        msg += `👤 ${p.name} - 🛂 ${p.passport_no} (${p.days} দিন)\n`;
                    });
                    await sendUltraMsgText(phone, msg);
                }
            };

            // নির্দিষ্ট নাম্বারে সেন্ড করা
            if (alIslahList.length > 0) await sendManpowerMsg('AL ISLAH INT', alIslahList, '+8801813382455');
            if (rezaVaiList.length > 0) await sendManpowerMsg('REZA VAI', rezaVaiList, '+8801630299458');
            
            debugLogs.push(`Sent Manpower Updates: AL ISLAH (${alIslahList.length}), REZA VAI (${rezaVaiList.length})`);
        }

        return NextResponse.json({ success: true, message: "Manpower Update Processed Successfully", logs: debugLogs });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message, logs: debugLogs });
    }
}