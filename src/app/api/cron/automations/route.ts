// ফাইল পাথ: src/app/api/cron/automations/route.ts

import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const MANAGER_PHONES: Record<string, string> = {
    "SHAWON": "+8801313384227",
    "SUBHAN": "+966546326248",
    "SANY": "+966545267691",
    "MEHEDI": "+966531195711"
};

const INSTANCE_ID = 'instance165313';
const TOKEN = 'j4wmrhbthtv5m0w5';

const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const payload = { token: TOKEN, to: phone, body: text };
        const res = await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
        return await res.json();
    } catch(e: any) { return { error: e.message }; }
};

const sendUltraMsgDocument = async (phone: string, docUrl: string, filename: string, caption: string) => {
    try {
        const payload = { token: TOKEN, to: phone, document: docUrl, filename: filename, caption: caption };
        const res = await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/document`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
        return await res.json();
    } catch(e: any) { return { error: e.message }; }
};

export async function GET() {
    const debugLogs: any[] = []; 

    try {
        const now = Date.now();
        const today = new Date().toISOString().split('T')[0];
        debugLogs.push(`System Time Now (ms): ${now}`);

        // -----------------------------------------------------
        // 1. FLIGHT 12 HOURS LOGIC (Sent to 01979492515)
        // -----------------------------------------------------
        const { data: flightPassports, error: flightErr } = await supabase
            .from('passport_list')
            .select('id, name, passport_no, flight_date')
            .not('flight_date', 'is', null);

        if (!flightErr && flightPassports) {
            for (const p of flightPassports) {
                const flightTime = new Date(p.flight_date).getTime();
                const diffMs = now - flightTime;
                
                if (diffMs >= 43200000) { // 12 hours passed
                    let finalPath = '';
                    const { data: folderFiles } = await supabase.storage.from('tickets').list(p.passport_no);
                    const folderVisa = folderFiles?.find(f => f.name.toLowerCase().includes('visa'));
                    
                    if (folderVisa) {
                        finalPath = `${p.passport_no}/${folderVisa.name}`;
                    } else {
                        const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: 'Visa' });
                        const safeName = p.name ? p.name.replace(/[^a-zA-Z0-9]/g, '_') : '';
                        const rootVisa = rootFiles?.find(f => f.name.includes(p.passport_no) || (safeName && f.name.includes(safeName)));
                        
                        if (rootVisa) {
                            finalPath = rootVisa.name;
                        } else {
                            const { data: passFiles } = await supabase.storage.from('tickets').list(`passports/${p.passport_no}`);
                            const passVisa = passFiles?.find(f => f.name.toLowerCase().includes('visa'));
                            if (passVisa) finalPath = `passports/${p.passport_no}/${passVisa.name}`;
                        }
                    }

                    const targetPhone = '+8801979492515';
                    if (finalPath) {
                        const { data: urlData } = supabase.storage.from('tickets').getPublicUrl(finalPath);
                        const msg = `✈️ ফ্লাইট সম্পন্ন হয়েছে!\n\n👤 নাম: ${p.name}\n🛂 পাসপোর্ট নং: ${p.passport_no}\n\n📌 দয়া করে ইকামার জন্য সাবমিট করুন।`;
                        await sendUltraMsgDocument(targetPhone, urlData.publicUrl, `Visa_${p.passport_no}.pdf`, msg);
                    } else {
                        const msg = `✈️ ফ্লাইট সম্পন্ন হয়েছে!\n\n👤 নাম: ${p.name}\n🛂 পাসপোর্ট নং: ${p.passport_no}\n\n📌 দয়া করে ইকামার জন্য সাবমিট করুন। (ভিসা কপি স্টোরেজে পাওয়া যায়নি)`;
                        await sendUltraMsgText(targetPhone, msg);
                    }

                    await supabase.from('passport_list').update({ flight_date: null }).eq('id', p.id);
                }
            }
        }

        // -----------------------------------------------------
        // 2. DAILY ALERTS (In Room & In Work Reminders)
        // -----------------------------------------------------
        const { data: cronLog } = await supabase.from('cron_logs').select('*').eq('log_date', today).maybeSingle();
        
        if (!cronLog) {
            
            // 🏨 A. In Room Reminder (>= 3 Days) -> is_in_visa_excel রিমুভ করা হয়েছে
            const { data: roomPassports } = await supabase
                .from('passport_list')
                .select('name, passport_no, ksa_status_note, category, in_room_date')
                .eq('ksa_status', 'In Room')
                .not('in_room_date', 'is', null);

            if (roomPassports) {
                for (const p of roomPassports) {
                    const daysInRoom = Math.floor((now - new Date(p.in_room_date).getTime()) / (1000 * 60 * 60 * 24));
                    if (daysInRoom >= 3 && p.ksa_status_note) {
                        const mngPhone = MANAGER_PHONES[p.ksa_status_note];
                        if (mngPhone) {
                            const msg = `⚠️ *কাজের আপডেট (জরুরী রিমাইন্ডার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category || 'N/A'}*\n\n📌 এই যাত্রী *${daysInRoom} দিন* ধরে রুমে বসে আছেন।\nদয়া করে দ্রুত উনাকে কাজে দেওয়ার ব্যবস্থা করুন।`;
                            await sendUltraMsgText(mngPhone, msg);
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
                        const mngPhone = MANAGER_PHONES[p.ksa_status_note];
                        if (mngPhone) {
                            const msg = `⚠️ *কাফেলা এলার্ট (৪৫ দিন পার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category || 'N/A'}*\n\n📌 এই যাত্রীর কাজে যাওয়া *${daysInWork} দিন* পার হয়েছে।\nদয়া করে দ্রুত কাফেলা (Kafela) করার ব্যবস্থা করুন।`;
                            await sendUltraMsgText(mngPhone, msg);
                        }
                    }
                }
            }

            // Save execution log
            await supabase.from('cron_logs').insert([{ log_date: today }]);
        }

        return NextResponse.json({ success: true, message: "Automations Processed", logs: debugLogs });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message, logs: debugLogs });
    }
}