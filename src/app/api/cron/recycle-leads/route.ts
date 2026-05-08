// ফাইল পাথ: src/app/api/cron/recycle-leads/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ৭২ ঘণ্টা (৩ দিন) পুরোনো লিড (আপনার টেস্ট করার জন্য এখানে ৫ মিনিট দেওয়া থাকলে সেভাবেই কাজ করবে)
        const seventyTwoHoursAgo = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

        // 🎯 VERCEL CRASH FIX: প্রতি মিনিটে সর্বোচ্চ ২০ জনকে পাঠাবে (লিমিট ২০)
        const { data: oldLeads, error: fetchError } = await supabase
            .from('leads')
            .select('*')
            .in('source', ['paid_leads', 'web']) 
            .neq('status', 'Interested') 
            .neq('status', 'Recycled')   
            .lt('created_at', seventyTwoHoursAgo)
            .limit(20); 

        if (fetchError) throw fetchError;

        if (!oldLeads || oldLeads.length === 0) {
            return NextResponse.json({ success: true, message: "No old leads found to recycle right now." });
        }

        // 🎯 FIX: 'phone' কলামটি রিমুভ করা হলো। শুধু নাম ও ইউজারনেম আনা হচ্ছে।
        const { data: remoteStaffs } = await supabase
            .from('remote_staff_list')
            .select('full_name, username') 
            .ilike('status', '%approved%'); 

        if (!remoteStaffs || remoteStaffs.length === 0) {
            return NextResponse.json({ success: false, message: "No remote staff available (Status must be Approved)." });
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

        // 🎯 মেইন staff_list থেকে সব নাম্বার একসাথে নিয়ে আসা হচ্ছে (যাতে মেসেজ পাঠানো যায়)
        const { data: mainStaffs } = await supabase.from('staff_list').select('username, phone');

        const newRemoteLeads: any[] =[];
        const messagesToSend: any[] =[];

        // রিমোট স্টাফদের লিস্ট র্যান্ডমাইজ করা যাতে লিড সমানভাবে বন্টন হয়
        const shuffledStaffs = [...remoteStaffs].sort(() => 0.5 - Math.random());

        oldLeads.forEach((lead, index) => {
            const assignedStaffObj = shuffledStaffs[index % shuffledStaffs.length];
            const assignedStaffName = assignedStaffObj.full_name;
            const assignedStaffUsername = assignedStaffObj.username;
            
            // 🎯 মেইন টেবিল থেকে ওই স্টাফের নাম্বারটি খুঁজে বের করা
            const mainStaffMatch = mainStaffs?.find(s => s.username === assignedStaffUsername);
            const assignedStaffPhone = mainStaffMatch?.phone;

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

        // 🚀 5. ফাস্ট হোয়াটসঅ্যাপ মেসেজ সেন্ডিং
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