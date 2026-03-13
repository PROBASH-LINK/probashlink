// ফাইল পাথ: src/app/api/cron/followup/route.ts
import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export async function GET(request: Request) {
    const now = new Date().toISOString();
    
    // ১. শুধুমাত্র PENDING স্ট্যাটাসের ফলো-আপ ডাটা আনবে
    const { data: jobs, error } = await supabase
        .from('lead_followups')
        .select(`
            id, 
            lead_mobile, 
            step,
            leads (name, city),
            staff_list (name, phone)
        `)
        .eq('status', 'PENDING')
        .lte('scheduled_at', now);

    if (error || !jobs) return NextResponse.json({ success: false, error: error?.message });

    for (const job of jobs) {
        // মেসেজ পাঠানোর জন্য কাস্টমারের নাম্বার ও স্টাফের তথ্য
        const customerPhone = job.lead_mobile; // লিড টেবিল থেকে পাওয়া মোবাইল
        const staffName = job.staff_list?.name || "আমাদের প্রতিনিধি";
        const staffPhone = job.staff_list?.phone || "01964716016";

        // কাস্টমারকে পাঠানোর মেসেজ
        const message = `👋 *AL ISLAH INTERNATIONAL (RL-1628)* - ফলো-আপ\n\nআসসালামু আলাইকুম,\nআপনি আমাদের ওয়েবসাইটে বিদেশে যাওয়ার জন্য আবেদন করেছিলেন। এ বিষয়ে আপনার কোনো প্রশ্ন বা বিস্তারিত কিছু জানার থাকলে, দয়া করে আমাদের অফিস প্রতিনিধি *${staffName}* এর সাথে সরাসরি কথা বলুন। তিনি আপনার ফাইলটি প্রসেস করার জন্য দায়িত্বে আছেন।\n\n👤 *অফিস প্রতিনিধি:* ${staffName}\n📱 *মোবাইল নম্বর:* ${staffPhone}\n\nসরাসরি কথা বলতে লিংকে ক্লিক করুন:\n🔗 https://wa.me/${staffPhone.replace(/\D/g, "")}\n\nওয়েবসাইট লিংকঃ alislahint.com\n*AL ISLAH INTERNATIONAL (RL-1628)*`;

        // শুধুমাত্র কাস্টমারকে মেসেজ পাঠানো হচ্ছে
        try {
            await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/send-whatsapp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: customerPhone, message })
            });

            // ২. মেসেজ পাঠানো শেষে স্ট্যাটাস COMPLETED করে দেওয়া
            await supabase
                .from('lead_followups')
                .update({ status: 'COMPLETED' })
                .eq('id', job.id);

        } catch (err) {
            console.error("Follow-up WA Error:", err);
        }
    }
    
    return NextResponse.json({ success: true, processed: jobs.length });
}