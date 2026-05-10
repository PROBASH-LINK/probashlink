// ফাইল পাথ: src/app/api/cron/recycle-leads/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ==========================================
        // 🕐 1. Time Check (10 AM to 5 PM BD Time)
        // ==========================================
        const now = new Date();
        const bdTime = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
        const bdHour = bdTime.getHours(); // 0 to 23

        // যদি সকাল ১০টার আগে বা বিকেল ৫টার (১৭:০০) পর হয়, তবে কাজ করবে না
        if (bdHour < 10 || bdHour >= 17) {
            return NextResponse.json({ success: true, message: "Outside operating hours (10 AM - 5 PM BD Time). System is resting." });
        }

        // ==========================================
        // 🎯 2. Fetch Old Leads (Limit 20 per minute)
        // ==========================================
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        const { data: oldLeads, error: fetchError } = await supabase
            .from('leads')
            .select('*')
            .in('source',['paid_leads', 'web']) 
            .neq('status', 'Interested') 
            .neq('status', 'Recycled')   
            .lt('created_at', twentyFourHoursAgo)
            .limit(20); 

        if (fetchError) throw fetchError;
        if (!oldLeads || oldLeads.length === 0) {
            return NextResponse.json({ success: true, message: "No old leads found to recycle right now." });
        }

        // ==========================================
        // 👥 3. Fetch All Eligible Staffs (Main + Remote)
        // ==========================================
        const { data: mainStaffs } = await supabase.from('staff_list').select('name, phone').eq('on_ad', true);
        const { data: remoteStaffs } = await supabase.from('remote_staff_list').select('full_name, whatsapp_number').ilike('status', '%approved%').eq('on_ad', true);

        let allEligibleStaffs: any[] =[];
        
        if (mainStaffs) {
            mainStaffs.forEach(s => allEligibleStaffs.push({ name: s.name, phone: s.phone, type: 'main' }));
        }
        if (remoteStaffs) {
            remoteStaffs.forEach(s => allEligibleStaffs.push({ name: s.full_name, phone: s.whatsapp_number, type: 'remote' }));
        }

        if (allEligibleStaffs.length === 0) {
            return NextResponse.json({ success: false, message: "No eligible staffs available (Must be ON AD)." });
        }

        // ==========================================
        // 📊 4. Check Today's Quota (Max 10 per staff)
        // ==========================================
        bdTime.setHours(0, 0, 0, 0); // BD Midnight
        const utcStartOfBdDay = new Date(bdTime.getTime() - (6 * 60 * 60 * 1000)).toISOString();

        const { data: todayAssigned } = await supabase
            .from('leads')
            .select('assigned_to')
            .in('source', ['remote_apply', 'recycled_lead']) // রিসাইকেল করা সোর্সগুলো
            .gte('created_at', utcStartOfBdDay);

        const staffLeadCounts: Record<string, number> = {};
        if (todayAssigned) {
            todayAssigned.forEach(l => {
                staffLeadCounts[l.assigned_to] = (staffLeadCounts[l.assigned_to] || 0) + 1;
            });
        }

        // যারা ইতিমধ্যে ১০টি লিড পেয়ে গেছে, তাদের লিস্ট থেকে বাদ দেওয়া
        let staffNeedingLeads = allEligibleStaffs.filter(s => (staffLeadCounts[s.name] || 0) < 10);

        if (staffNeedingLeads.length === 0) {
            return NextResponse.json({ success: true, message: "All staffs have already received their maximum quota (10 leads) for today." });
        }

        // ==========================================
        // ⚙️ 5. Distribute Leads Round-Robin
        // ==========================================
        const newLeadsToInsert: any[] =[];
        const messagesToSend: any[] = [];
        const oldIdsToUpdate: number[] =[];
        
        // র্যান্ডমাইজ স্টাফ লিস্ট
        staffNeedingLeads = staffNeedingLeads.sort(() => 0.5 - Math.random());
        let staffIndex = 0;

        for (const lead of oldLeads) {
            if (staffNeedingLeads.length === 0) break; // সবার ১০টি পূর্ণ হয়ে গেলে ব্রেক

            const currentStaff = staffNeedingLeads[staffIndex];
            
            // কাউন্ট বাড়ানো
            staffLeadCounts[currentStaff.name] = (staffLeadCounts[currentStaff.name] || 0) + 1;
            const currentDailyCount = staffLeadCounts[currentStaff.name];

            newLeadsToInsert.push({
                name: lead.name,
                mobile: lead.mobile,
                city: lead.city,
                country: lead.country || "Saudi Arabia",
                trade: lead.trade || "Visa Application",
                source: currentStaff.type === 'remote' ? "remote_apply" : "recycled_lead", 
                status: "New", 
                assigned_to: currentStaff.name
            });
            oldIdsToUpdate.push(lead.id);

            if (currentStaff.phone) {
                let cleanPhone = currentStaff.phone.replace(/\D/g, "");
                if (cleanPhone.length === 11 && cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;

                const msg = `🚀 *New Lead Assigned!*\n\n*🎯 আজকের লিড নং: ${currentDailyCount.toString().padStart(2, '0')} / 10*\n\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন। WHATSAPP না থাকলে সিমে সরাসরি কল করুন\n\n👤 *ক্লায়েন্টের নাম:* ${lead.name}\n📱 *মোবাইল নম্বর:* ${lead.mobile}\n📍 *শহর / জেলা:* ${lead.city || "Not Provided"}\n\n*‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে নাম্বারটি অন্য স্টাফকে দেওয়া হতে পারে।`;
                
                messagesToSend.push({ phone: cleanPhone, message: msg });
            }

            // যদি এই স্টাফের ১০টি পূর্ণ হয়ে যায়, তবে তাকে লিস্ট থেকে রিমুভ করা
            if (currentDailyCount >= 10) {
                staffNeedingLeads.splice(staffIndex, 1);
                if (staffIndex >= staffNeedingLeads.length) staffIndex = 0; 
            } else {
                staffIndex = (staffIndex + 1) % staffNeedingLeads.length;
            }
        }

        // ==========================================
        // 💾 6. Save Data & Send WhatsApp
        // ==========================================
        if (newLeadsToInsert.length > 0) {
            const { error: insertError } = await supabase.from('leads').insert(newLeadsToInsert);
            if (insertError) throw insertError;

            await supabase.from('leads').update({ status: 'Recycled' }).in('id', oldIdsToUpdate);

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
        }

        return NextResponse.json({ 
            success: true, 
            message: `${newLeadsToInsert.length} leads successfully recycled and distributed!` 
        });

    } catch (error: any) {
        console.error("Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}