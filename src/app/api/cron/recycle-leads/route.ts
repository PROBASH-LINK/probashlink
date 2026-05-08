// ফাইল পাথ: src/app/api/cron/recycle-leads/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // 🎯 ২৪ ঘণ্টা (১ দিন) পুরোনো লিড বের করার লজিক
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        // 🎯 VERCEL CRASH FIX: প্রতি মিনিটে সর্বোচ্চ ২০ জনকে পাঠাবে (লিমিট ২০)
        const { data: oldLeads, error: fetchError } = await supabase
            .from('leads')
            .select('*')
            .in('source',['paid_leads', 'web']) 
            .neq('status', 'Interested') 
            .neq('status', 'Recycled')   
            .lt('created_at', twentyFourHoursAgo) // 🎯 ২৪ ঘণ্টার কন্ডিশন
            .limit(20); 

        if (fetchError) throw fetchError;

        if (!oldLeads || oldLeads.length === 0) {
            return NextResponse.json({ success: true, message: "No old leads found to recycle right now." });
        }

        // 🚀 FIX: স্ট্যাটাস 'Approved' এবং 'on_ad' ট্রু (ON AD) হতে হবে
        const { data: remoteStaffs, error: staffError } = await supabase
            .from('remote_staff_list')
            .select('full_name, whatsapp_number') 
            .ilike('status', '%approved%')
            .eq('on_ad', true); 

        if (staffError) throw staffError;

        if (!remoteStaffs || remoteStaffs.length === 0) {
            return NextResponse.json({ success: false, message: "No eligible remote staff available (Must be Approved & ON AD)." });
        }

        // 1. আজকের দিনের শুরু
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        // 2. ডাটাবেস থেকে স্টাফদের আজকের রিমোট লিড কাউন্ট বের করা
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

        // রিমোট স্টাফদের লিস্ট র্যান্ডমাইজ করা যাতে লিড সমানভাবে বন্টন হয়
        const shuffledStaffs = [...remoteStaffs].sort(() => 0.5 - Math.random());

        oldLeads.forEach((lead, index) => {
            const assignedStaffObj = shuffledStaffs[index % shuffledStaffs.length];
            const assignedStaffName = assignedStaffObj.full_name;
            const assignedStaffPhone = assignedStaffObj.whatsapp_number; 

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

        // 3. নতুন লিড সেভ করা
        const { error: insertError } = await supabase.from('leads').insert(newRemoteLeads);
        if (insertError) throw insertError;

        // 4. পুরোনো লিডের স্ট্যাটাস আপডেট করা 
        const oldIds = oldLeads.map(l => l.id);
        await supabase.from('leads').update({ status: 'Recycled' }).in('id', oldIds);

        // ========================================================
        // 🚀 5. ফাস্ট হোয়াটসঅ্যাপ মেসেজ সেন্ডিং (Fix: Instance 165608)
        // ========================================================
        const instanceId = 'instance165608';
        const token = 'u5vg1nipbiuzwz34'; 
        
        if (instanceId && token) {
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