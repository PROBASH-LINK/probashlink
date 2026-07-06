import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";

export const dynamic = 'force-dynamic';

const INSTANCE_ID = 'instance165313';
const TOKEN = 'j4wmrhbthtv5m0w5';

// WhatsApp এ ছবিসহ মেসেজ পাঠানোর ফাংশন
const sendUltraMsgImage = async (phone: string, imageUrl: string, caption: string) => {
    try {
        const payload = { token: TOKEN, to: phone, image: imageUrl, caption: caption };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/image`, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) 
        });
    } catch(e) {
        console.error(e);
    }
};

export async function GET() {
    try {
        // ১. Pending Money Receipts এর হিসাব বের করা
        const { data: receipts } = await supabase.from('money_receipts').select('amount').eq('status', 'Pending');
        const receiptCount = receipts?.length || 0;
        const receiptTotal = receipts?.reduce((sum, r) => sum + (Number(r.amount) || 0), 0) || 0;

        // ২. Pending Rider Tasks এর হিসাব বের করা
        const { data: tasks } = await supabase.from('rider_tasks').select('amount').eq('status', 'Pending');
        const taskCount = tasks?.length || 0;
        const taskTotal = tasks?.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) || 0;

        // যদি কোনো কিছুই পেন্ডিং না থাকে, তবে মেসেজ যাবে না
        if (receiptCount === 0 && taskCount === 0) {
            return NextResponse.json({ success: true, message: "Everything is clear. No pending approvals." });
        }

        // ৩. সুন্দর ইমোজি সহ মেসেজ তৈরি করা
        let msg = `🔔 *Daily Pending Approval Alert*\n\nদয়া করে ড্যাশবোর্ডে লগইন করে নিচের পেন্ডিং এন্ট্রিগুলো চেক করে দ্রুত অ্যাপ্রুভাল বা ক্লিয়ারেন্স দিন:\n\n`;

        if (receiptCount > 0) {
            msg += `💰 *Money Receipts (Pending):*\n▪️ মোট রিসিট: ${receiptCount} টি\n▪️ মোট এমাউন্ট: ${receiptTotal.toLocaleString()} ৳\n\n`;
        }

        if (taskCount > 0) {
            msg += `🛵 *Rider Settlement (Pending):*\n▪️ মোট টাস্ক: ${taskCount} টি\n▪️ মোট এমাউন্ট: ${taskTotal.toLocaleString()} ৳\n\n`;
        }

        msg += `🔗 *Login:* https://www.alislahint.com/management/login\n\n🏢 AL ISLAH INT. (RL-1628)`;

        // ৪. মেসেজের সাথে পাঠানোর জন্য একটি অ্যালার্ট ছবি বা কোম্পানির লোগো (যেকোনো লাইভ ইমেজ লিংক)
        const alertImageUrl = "https://cdn-icons-png.flaticon.com/512/6785/6785368.png"; 

        // ৫. মেসেজ রিসিভ করার নাম্বারগুলো (Admin)
        const adminPhones = ["+8801929441286"]; 

        for (const phone of adminPhones) {
            await sendUltraMsgImage(phone, alertImageUrl, msg);
        }

        return NextResponse.json({ success: true, message: "Approval alerts sent successfully." });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}