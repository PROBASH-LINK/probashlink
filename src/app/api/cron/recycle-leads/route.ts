import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const seventyTwoHoursAgo = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

        // 1. Fetching old leads
        const { data: oldLeads, error: fetchError } = await supabase
            .from('leads')
            .select('*')
            .in('source',['paid_leads', 'web']) 
            .neq('status', 'Interested') 
            .neq('status', 'Recycled')   
            .lt('created_at', seventyTwoHoursAgo)
            .limit(20); 

        if (fetchError) throw fetchError;

        if (!oldLeads || oldLeads.length === 0) {
            return NextResponse.json({ success: true, message: "No old leads found to recycle right now." });
        }

        // 🎯 2. DIAGNOSTIC FETCH: ডাটাবেস থেকে সব রিমোট স্টাফ নিয়ে আসা হচ্ছে (কোনো ফিল্টার ছাড়া)
        const { data: allRemoteStaffs, error: staffError } = await supabase
            .from('remote_staff_list')
            .select('full_name, phone, status');

        if (staffError) {
            return NextResponse.json({ success: false, error: "Database error when fetching remote staff: " + staffError.message });
        }

        if (!allRemoteStaffs || allRemoteStaffs.length === 0) {
            return NextResponse.json({ success: false, message: "Table 'remote_staff_list' is completely EMPTY or RLS is still blocking!" });
        }

        // 🎯 3. JavaScript দিয়ে ফিল্টার করে দেখা হচ্ছে
        const approvedStaffs = allRemoteStaffs.filter(s => 
            s.status && s.status.toLowerCase().includes('approved')
        );

        // 🚨 যদি Approved স্টাফ না পায়, তবে সে স্ক্রিনে দেখাবে আসলে কী স্ট্যাটাস সেভ করা আছে!
        if (approvedStaffs.length === 0) {
            // ডাটাবেসে থাকা প্রথম ১০টি স্ট্যাটাস স্ক্রিনে দেখানোর জন্য
            const rawStatuses = allRemoteStaffs.slice(0, 10).map(s => `[${s.status}]`);
            return NextResponse.json({ 
                success: false, 
                message: "স্টাফ পাওয়া গেছে, কিন্তু কারো স্ট্যাটাস 'Approved' নয়!",
                what_is_in_database: rawStatuses 
            });
        }

        // 4. বাকি কাজ (রিসাইক্লিং) আগের মতোই চলবে...
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const { data: todayRemoteLeads } = await supabase
            .from('leads')
            .select('assigned_to')
            .eq('source', 'remote_apply')
            .gte('created_at', todayStart.toISOString());

        const staffLeadCounts: Record<string, number> = {};
        if (todayRemoteLeads) {
            todayRemoteLeads.forEach(l => {
                staffLeadCounts[l.assigned_to] = (staffLeadCounts[l.assigned_to] || 0) + 1;
            });
        }

        const newRemoteLeads: any[] =[];
        const messagesToSend: any[] =[];

        const shuffledStaffs = [...approvedStaffs].sort(() => 0.5 - Math.random());

        oldLeads.forEach((lead, index) => {
            const assignedStaffObj = shuffledStaffs[index % shuffledStaffs.length];
            const assignedStaffName = assignedStaffObj.full_name;
            const assignedStaffPhone = assignedStaffObj.phone;

            staffLeadCounts[assignedStaffName] = (staffLeadCounts[assignedStaffName] || 0) + 1;
            const currentLeadNumber = staffLeadCounts[assignedStaffName].toString().padStart(2, '0');

            newRemoteLeads.push({
                name: lead.name,
                mobile: lead.mobile,
                city: lead.city,
                country: lead.country || "Saudi Arabia",
                trade: lead.trade || "Visa Application",
                source: "remote_apply", 
                status: "New", 
                assigned_to: assignedStaffName
            });

            if (assignedStaffPhone) {
                let cleanPhone = assignedStaffPhone.replace(/\D/g, "");
                if (cleanPhone.length === 11 && cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;

                const msg = `🚀 *New Lead Assigned!*\n\n*🎯 আজকের লিড নং: ${currentLeadNumber}*\n\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন। WHATSAPP না থাকলে সিমে সরাসরি কল করুন\n\n👤 *ক্লায়েন্টের নাম:* ${lead.name}\n📱 *মোবাইল নম্বর:* ${lead.mobile}\n📍 *শহর / জেলা:* ${lead.city || "Not Provided"}\n\n*‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে নাম্বারটি অন্য স্টাফকে দেওয়া হতে পারে।`;
                
                messagesToSend.push({ phone: cleanPhone, message: msg });
            }
        });

        const { error: insertError } = await supabase.from('leads').insert(newRemoteLeads);
        if (insertError) throw insertError;

        const oldIds = oldLeads.map(l => l.id);
        await supabase.from('leads').update({ status: 'Recycled' }).in('id', oldIds);

        const instanceId = process.env.ULTRAMSG_STAFF_INSTANCE_ID || process.env.ULTRAMSG_INSTANCE_ID || '';
        const token = process.env.ULTRAMSG_STAFF_TOKEN || process.env.ULTRAMSG_TOKEN || '';
        
        if (instanceId && token) {
            messagesToSend.forEach((msgData, idx) => {
                setTimeout(() => {
                    const formattedPhone = msgData.phone.startsWith('+') ? msgData.phone : `+${msgData.phone}`;
                    const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
                    
                    const params = new URLSearchParams();
                    params.append('token', token);
                    params.append('to', formattedPhone);
                    params.append('body', msgData.message);

                    fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString() }).catch(e=>e);
                }, idx * 250); 
            });
        }

        return NextResponse.json({ 
            success: true, 
            message: `${oldLeads.length} leads successfully recycled and assigned in this batch!` 
        });

    } catch (error: any) {
        console.error("Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}