// ফাইল পাথ: src/app/api/cron/daily-alerts/route.ts

import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const MANAGER_PHONES: Record<string, string> = {
    "SAWON": "+966578245124",
    "SUBHAN": "+966546326248",
    "SANY": "+966545267691",
    "MEHEDI": "+966531195711"
};

const INSTANCE_ID = 'instance165313';
const TOKEN = 'j4wmrhbthtv5m0w5';

const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const payload = { token: TOKEN, to: phone, body: text };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
    } catch(e) {}
};

export async function GET() {
    const debugLogs: any[] = []; 

    try {
        const now = Date.now();
        debugLogs.push(`Running Daily Alerts (In Room & In Work)...`);

        // 🏨 A. In Room Reminder (>= 3 Days)
        const { data: roomPassports } = await supabase
            .from('passport_list')
            .select('name, passport_no, ksa_status_note, category, in_room_date')
            .eq('ksa_status', 'In Room')
            .not('in_room_date', 'is', null);

        if (roomPassports) {
            for (const p of roomPassports) {
                const daysInRoom = Math.floor((now - new Date(p.in_room_date).getTime()) / (1000 * 60 * 60 * 24));
                if (daysInRoom >= 3 && p.ksa_status_note) {
                    const msg = `⚠️ *কাজের আপডেট (জরুরী রিমাইন্ডার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category || 'N/A'}*\n\n📌 এই যাত্রী *${daysInRoom} দিন* ধরে রুমে বসে আছেন।\nদয়া করে দ্রুত উনাকে কাজে দেওয়ার ব্যবস্থা করুন।`;
                    if (MANAGER_PHONES[p.ksa_status_note]) {
                        await sendUltraMsgText(MANAGER_PHONES[p.ksa_status_note], msg);
                        debugLogs.push(`Sent Room Alert: ${p.passport_no} to ${p.ksa_status_note}`);
                    }
                }
            }
        }

        // 👷‍♂️ B. In Work Reminder (>= 45 Days)
        const { data: workPassports } = await supabase
            .from('passport_list')
            .select('name, passport_no, ksa_status_note, category, in_work_date')
            .eq('ksa_status', 'In Work')
            .not('in_work_date', 'is', null);

        if (workPassports) {
            for (const p of workPassports) {
                const daysInWork = Math.floor((now - new Date(p.in_work_date).getTime()) / (1000 * 60 * 60 * 24));
                if (daysInWork >= 45 && p.ksa_status_note) {
                    const msg = `⚠️ *কাফেলা এলার্ট (৪৫ দিন পার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category || 'N/A'}*\n\n📌 এই যাত্রীর কাজে যাওয়া *${daysInWork} দিন* পার হয়েছে।\nদয়া করে দ্রুত কাফেলা (Kafela) করার ব্যবস্থা করুন।`;
                    if (MANAGER_PHONES[p.ksa_status_note]) {
                        await sendUltraMsgText(MANAGER_PHONES[p.ksa_status_note], msg);
                        debugLogs.push(`Sent Work Alert: ${p.passport_no} to ${p.ksa_status_note}`);
                    }
                }
            }
        }

        return NextResponse.json({ success: true, message: "Daily Alerts Processed", logs: debugLogs });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}