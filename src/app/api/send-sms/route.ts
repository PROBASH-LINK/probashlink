// ফাইল পাথ: src/app/api/send-sms/route.ts
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { numbers, message } = await request.json();
    
    // 🎯 BulkSMSBD API Credentials
    const apiKey = process.env.SMS_API_KEY || "HQhy3vfn2LSgTHE8RSSw"; 
    const senderId = process.env.SMS_SENDER_ID || "8809648904790"; 

    if (!numbers || numbers.length === 0 || !message) {
      return NextResponse.json({ success: false, error: 'Numbers and message are required' }, { status: 400 });
    }

    // 🎯 নাম্বারগুলোকে 880 দিয়ে ফরম্যাট করা (BulkSMSBD এর নিয়ম অনুযায়ী)
    const formattedNumbers = numbers.map((n: string) => {
        let clean = n.replace(/\D/g, "");
        if (clean.startsWith("01")) return "88" + clean;
        if (!clean.startsWith("880")) return "880" + clean;
        return clean;
    }).join(',');

    // 🚀 BulkSMSBD API URL তৈরি করা
    const apiUrl = `http://bulksmsbd.net/api/smsapi?api_key=${apiKey}&type=text&number=${formattedNumbers}&senderid=${senderId}&message=${encodeURIComponent(message)}`;

    const res = await fetch(apiUrl);
    const data = await res.json();

    // BulkSMSBD এর Response Code 202 মানে SMS Successfully Submitted
    if (data.response_code === 202) {
        return NextResponse.json({ success: true, data });
    } else {
        // যদি ব্যালেন্স না থাকে বা অন্য কোনো এরর হয়
        return NextResponse.json({ success: false, error: data.error_message || "SMS Provider Error", data }, { status: 400 });
    }

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}