// ফাইল পাথ: src/app/api/cron/followup/route.ts
import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export async function GET(request: Request) {
    // 🚀 বাংলাদেশ সময়ের সাথে মিল রেখে বর্তমান সময় নির্ধারণ
    const now = new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" });
    const nowISO = new Date(now).toISOString();
    
    const { data: jobs, error } = await supabase
        .from('lead_followups')
        .select('*')
        .eq('status', 'PENDING')
        .lte('scheduled_at', nowISO); // এখন ডেটাবেসের UTC সময়ের সাথে তুলনা করবে

    if (error) return NextResponse.json({ success: false, error: error.message });
    if (!jobs || jobs.length === 0) return NextResponse.json({ success: true, processed: 0 });

    for (const job of jobs) {
        // অ্যাসাইন করা স্টাফের ডাটাবেস থেকে নাম ও নাম্বার বের করা
        const { data: staffData } = await supabase.from('staff_list').select('name, phone').eq('username', job.staff_username).single();

        const staffName = staffData?.name || "অফিস স্টাফ";
        const staffPhone = staffData?.phone || "01964716016";
        const customerPhone = job.lead_mobile;

        // WhatsApp লিংকের জন্য নাম্বার ফরম্যাটিং (88 যুক্ত করা)
        let waLinkPhone = staffPhone ? staffPhone.replace(/\D/g, "") : "";
        if (waLinkPhone.startsWith("01")) {
            waLinkPhone = "88" + waLinkPhone;
        }

        // 🎯 আপডেট করা মেসেজ টেমপ্লেট
        const message = `👋 AL ISLAH INTERNATIONAL (RL-1628) - ফলো-আপ

আসসালামু আলাইকুম,
আপনি আমাদের ওয়েবসাইটে বিদেশে যাওয়ার জন্য আবেদন করেছিলেন। এ বিষয়ে আপনার কোনো প্রশ্ন বা বিস্তারিত কিছু জানার থাকলে, দয়া করে আমাদের অফিস প্রতিনিধি ${staffName} এর সাথে সরাসরি কথা বলুন।

👤 অফিস প্রতিনিধি: ${staffName} 
📱 মোবাইল নম্বর: ${staffPhone}

সরাসরি WHATSAPP এ কথা বলতে লিংকে ক্লিক করুন:
🔗 https://wa.me/${waLinkPhone}

ঠিকানাঃ ক-০৯, কুরাতলী, কুরিল বিশ্বরোড, খিলখেত, ঢাকা-১২২৯
ওয়েবসাইটঃ alislahint.com
অফিস আইপি নাম্বারঃ 09647160160
ফেসবুকঃ facebook.com/alislah1628

AL ISLAH INTERNATIONAL (RL-1628)`;

        try {
            const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://alislahint.com';
            
            // 🚀 target: 'customer' ব্যবহার করায় অফিসিয়াল নাম্বার থেকে মেসেজ যাবে
            await fetch(`${baseUrl}/api/send-whatsapp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    phone: customerPhone, 
                    message: message, 
                    target: 'customer' 
                }) 
            });

            await supabase.from('lead_followups').update({ status: 'COMPLETED' }).eq('id', job.id);

        } catch (err) {
            console.error("Follow-up WA Error for ID " + job.id, err);
        }
    }
    
    return NextResponse.json({ success: true, processed: jobs.length });
}