// ফাইল পাথ: src/app/api/cron/automations/route.ts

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
    } catch(e) {}
};

const sendUltraMsgDocument = async (phone: string, docUrl: string, filename: string, caption: string) => {
    try {
        const payload = { token: TOKEN, to: phone, document: docUrl, filename: filename, caption: caption };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/document`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
    } catch(e) {}
};

export async function GET() {
    const debugLogs: any[] = []; 

    try {
        const now = Date.now();
        debugLogs.push(`Running Hourly Flight Check...`);

        // 1. FLIGHT 12 HOURS LOGIC
        const { data: flightPassports } = await supabase
            .from('passport_list')
            .select('id, name, passport_no, flight_date')
            .not('flight_date', 'is', null);

        if (flightPassports) {
            for (const p of flightPassports) {
                const flightTime = new Date(p.flight_date).getTime();
                if ((now - flightTime) >= 43200000) { 
                    let finalPath = '';
                    const { data: folderFiles } = await supabase.storage.from('tickets').list(p.passport_no);
                    const folderVisa = folderFiles?.find(f => f.name.toLowerCase().includes('visa'));
                    
                    if (folderVisa) {
                        finalPath = `${p.passport_no}/${folderVisa.name}`;
                    } else {
                        const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: 'Visa' });
                        const safeName = p.name ? p.name.replace(/[^a-zA-Z0-9]/g, '_') : '';
                        const rootVisa = rootFiles?.find(f => f.name.includes(p.passport_no) || (safeName && f.name.includes(safeName)));
                        
                        if (rootVisa) finalPath = rootVisa.name;
                        else {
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
                    debugLogs.push(`Processed Flight PP: ${p.passport_no}`);
                }
            }
        }

        return NextResponse.json({ success: true, message: "Flight Check Processed", logs: debugLogs });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}