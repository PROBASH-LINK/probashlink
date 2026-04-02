// ফাইল পাথ: src/app/api/send-sms/route.ts
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { numbers, message } = await request.json();
    const apiKey = process.env.SMS_API_KEY; 
    const senderId = process.env.SMS_SENDER_ID || "8809617323456"; // আপনার সেন্ডার আইডি বা প্রোভাইডারের ডিফল্ট আইডি

    if (!numbers || numbers.length === 0 || !message) {
      return NextResponse.json({ success: false, error: 'Numbers and message are required' }, { status: 400 });
    }

    // নাম্বারগুলোকে 880 দিয়ে ফরম্যাট করা এবং কমা দিয়ে যুক্ত করা (Bulk SMS এর জন্য)
    const formattedNumbers = numbers.map((n: string) => {
        let clean = n.replace(/\D/g, "");
        if (clean.startsWith("01")) return "88" + clean;
        if (!clean.startsWith("880")) return "880" + clean;
        return clean;
    }).join(',');

    // 🚀 আপনার SMS প্রোভাইডারের API URL এখানে বসাবেন (উদাহরণস্বরূপ BulkSMSBD এর লিঙ্ক দেওয়া হলো)
    const apiUrl = `http://bulksmsbd.net/api/smsapi?api_key=${apiKey}&type=text&number=${formattedNumbers}&senderid=${senderId}&message=${encodeURIComponent(message)}`;

    const res = await fetch(apiUrl);
    const data = await res.json();

    return NextResponse.json({ success: true, data });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}