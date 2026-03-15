// ফাইল পাথ: src/app/api/cron/followup/route.ts
import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export async function GET(request: Request) {
    const now = new Date().toISOString();
    
    const { data: jobs, error } = await supabase
        .from('lead_followups')
        .select('*')
        .eq('status', 'PENDING')
        .lte('scheduled_at', now);

    if (error) return NextResponse.json({ success: false, error: error.message });
    if (!jobs || jobs.length === 0) return NextResponse.json({ success: true, processed: 0 });

    for (const job of jobs) {
        const { data: leadData } = await supabase.from('leads').select('name, mobile').eq('mobile', job.lead_mobile).single();
        const { data: staffData } = await supabase.from('staff_list').select('name, phone').eq('username', job.staff_username).single();

        const staffName = staffData?.name || "আমাদের প্রতিনিধি";
        const staffPhone = staffData?.phone || "01964716016";
        const customerPhone = job.lead_mobile;

        const message = `👋 *AL ISLAH INTERNATIONAL (RL-1628)* - ফলো-আপ\n\nআসসালামু আলাইকুম,\nআপনি আমাদের ওয়েবসাইটে বিদেশে যাওয়ার জন্য আবেদন করেছিলেন। এ বিষয়ে আপনার কোনো প্রশ্ন বা বিস্তারিত কিছু জানার থাকলে, দয়া করে আমাদের অফিস প্রতিনিধি *${staffName}* এর সাথে সরাসরি কথা বলুন। তিনি আপনার ফাইলটি প্রসেস করার জন্য দায়িত্বে আছেন।\n\n👤 *অফিস প্রতিনিধি:* ${staffName}\n📱 *মোবাইল নম্বর:* ${staffPhone}\n\nসরাসরি কথা বলতে লিংকে ক্লিক করুন:\n🔗 https://wa.me/${staffPhone.replace(/\D/g, "")}\n\nওয়েবসাইট লিংকঃ alislahint.com\n*AL ISLAH INTERNATIONAL (RL-1628)*`;

        try {
            const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://alislahint.com';
            
            // 🚀 এখানে API কে পাঠানো হচ্ছে target: 'customer', যাতে অফিসিয়াল নাম্বার ব্যবহার হয়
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