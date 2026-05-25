import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

// 🚀 ম্যানেজারদের হোয়াটসঅ্যাপ নাম্বার
const MANAGER_PHONES: Record<string, string> = {
    "SHAWON": "+8801313384227",
    "SUBHAN": "+966546326248",
    "SANY": "+966545267691"
};

// JSON ফরম্যাটে টেক্সট পাঠানো
const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const payload = { token: 'j4wmrhbthtv5m0w5', to: phone, body: text };
        const res = await fetch('https://api.ultramsg.com/instance165313/messages/chat', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify(payload) 
        });
        console.log("Text Sent:", await res.json());
    } catch(e) {
        console.error("WhatsApp Send Error:", e);
    }
};

// JSON ফরম্যাটে ডকুমেন্ট (URL) পাঠানো
const sendUltraMsgDocument = async (phone: string, docUrl: string, filename: string, caption: string) => {
    try {
        const payload = {
            token: 'j4wmrhbthtv5m0w5',
            to: phone,
            document: docUrl,
            filename: filename,
            caption: caption
        };
        const res = await fetch('https://api.ultramsg.com/instance165313/messages/document', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify(payload) 
        });
        console.log("Visa Document Sent:", await res.json());
    } catch(e) {
        console.error("WhatsApp Document Send Error:", e);
    }
};

export async function GET() {
    try {
        const now = Date.now();
        const today = new Date().toISOString().split('T')[0];

        // Fetch Data from DB
        const { data: passports } = await supabase
            .from('passport_list')
            .select('id, name, passport_no, staff, amount, due, status, visa_status, visa_issued_date, ksa_status, ksa_status_note, category, flight_date, in_room_date')
            .eq('is_in_visa_excel', true);

        const { data: staffData } = await supabase.from('staff_list').select('name, phone');
        const staffPhoneMap: any = {};
        if (staffData) staffData.forEach(s => staffPhoneMap[s.name] = s.phone);

        if (!passports) return NextResponse.json({ message: "No data found" });

        for (const p of passports) {
            
            // -----------------------------------------------------
            // 1. FLIGHT 12 HOURS LOGIC (Sent to 01979492515)
            // -----------------------------------------------------
            if (p.flight_date) {
                const flightTime = new Date(p.flight_date).getTime();
                
                // If 12 hours (43200000 ms) passed and status is not Delivered
                if (now >= flightTime + 43200000 && p.status !== 'Delivered') {
                    
                    // Search for Visa File in Storage (Ticket Folder)
                    let visaFile = null; let folderPath = '';
                    const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: p.passport_no });
                    visaFile = rootFiles?.find((f:any) => f.name.toLowerCase().includes('visa') && f.name.includes(p.passport_no));
                    
                    if (!visaFile) {
                        const { data: passFiles } = await supabase.storage.from('tickets').list('passports', { search: p.passport_no });
                        visaFile = passFiles?.find((f:any) => f.name.toLowerCase().includes('visa') && f.name.includes(p.passport_no));
                        if (visaFile) folderPath = 'passports/';
                    }

                    if (visaFile) {
                        // Get Public URL
                        const { data: urlData } = supabase.storage.from('tickets').getPublicUrl(folderPath + visaFile.name);
                        const msg = `✈️ *ফ্লাইট সম্পন্ন!*\n\n👤 নাম: ${p.name}\n🛂 পাসপোর্ট নং: ${p.passport_no}\n\n📌 এই পাসপোর্টটির ফ্লাইট সফলভাবে সম্পন্ন হয়েছে। দয়া করে ইকামার জন্য সাবমিট করুন।`;
                        
                        // Send message to 01979492515
                        await sendUltraMsgDocument('+8801979492515', urlData.publicUrl, `Visa_${p.passport_no}.pdf`, msg);
                        
                        // Prevent sending again by clearing flight_date in DB
                        await supabase.from('passport_list').update({ flight_date: null }).eq('id', p.id);
                    }
                }
            }

            // -----------------------------------------------------
            // 2. DAILY 10 AM ALERTS (Payment, Expiry & In Room)
            // -----------------------------------------------------
            // Check if 10 AM logic already ran today
            const { data: cronLog } = await supabase.from('cron_logs').select('*').eq('log_date', today).maybeSingle();
            
            if (!cronLog) {
                // A. Payment Due and Expiry Warning (🚀 Goes to Main Staff)
                if (p.visa_status === 'DONE' && p.status !== 'Delivered' && p.visa_issued_date) {
                    const paidAmount = (p.amount || 0) - (p.due || 0);
                    const daysPassed = Math.floor(Math.abs(Date.now() - new Date(p.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                    
                    let staffPhone = staffPhoneMap[p.staff];
                    if (staffPhone) {
                        if (staffPhone.startsWith("01")) staffPhone = "+88" + staffPhone;

                        if (daysPassed >= 75) {
                            const msg = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${p.staff}, আপনার ক্যান্ডিডেট *${p.name}* (PP: ${p.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${daysPassed} দিন* পার হয়ে গেছে।\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন।`;
                            await sendUltraMsgText(staffPhone, msg);
                        } else if (daysPassed >= 3 && paidAmount < 50000) {
                            const msg = `⚠️ জরুরী নোটিশ:\nHello ${p.staff}, আপনার ক্যান্ডিডেট ${p.name} (PP: ${p.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ${daysPassed} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${paidAmount} ৳。\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন।`;
                            await sendUltraMsgText(staffPhone, msg);
                        }
                    }
                }

                // B. In Room Reminder (> 3 Days) (🚀 Goes to Assigned Manager)
                if (p.ksa_status === 'In Room' && p.ksa_status_note && p.in_room_date) {
                    const daysInRoom = Math.floor((Date.now() - new Date(p.in_room_date).getTime()) / (1000 * 60 * 60 * 24));
                    if (daysInRoom >= 3) {
                        const mngPhone = MANAGER_PHONES[p.ksa_status_note];
                        if (mngPhone) {
                            const msg = `⚠️ *কাজের আপডেট (জরুরী রিমাইন্ডার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category || 'N/A'}*\n\n📌 এই যাত্রী *${daysInRoom} দিন* ধরে রুমে বসে আছেন।\nদয়া করে দ্রুত উনাকে কাজে দেওয়ার ব্যবস্থা করুন।`;
                            await sendUltraMsgText(mngPhone, msg);
                        }
                    }
                }
            }
        }
        
        // Save execution log so daily alerts don't run twice a day
        const { data: cronCheck } = await supabase.from('cron_logs').select('*').eq('log_date', today).maybeSingle();
        if (!cronCheck) {
            await supabase.from('cron_logs').insert([{ log_date: today }]);
        }

        return NextResponse.json({ success: true, message: "Hourly Automations executed successfully!" });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}