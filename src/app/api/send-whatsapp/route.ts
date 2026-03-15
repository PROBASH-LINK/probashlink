// ফাইল পাথ: src/app/api/send-whatsapp/route.ts
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const phone = body.phone;
    const message = body.message;
    // যদি target উল্লেখ না থাকে, তবে ডিফল্ট 'staff' ধরবে
    const target = body.target || 'staff'; 

    if (!phone || !message) {
      return NextResponse.json({ success: false, error: 'Phone and message required' }, { status: 400 });
    }

    let instanceId = '';
    let token = '';

    // 🚀 লজিক: টার্গেট অনুযায়ী আলাদা আলাদা নাম্বার (Instance) সিলেক্ট করবে
    if (target === 'customer') {
        // কাস্টমার হলে 01901883400 এর একাউন্ট
        instanceId = process.env.ULTRAMSG_CUSTOMER_INSTANCE_ID || '';
        token = process.env.ULTRAMSG_CUSTOMER_TOKEN || '';
    } else {
        // স্টাফ হলে 01929441286 এর একাউন্ট
        instanceId = process.env.ULTRAMSG_STAFF_INSTANCE_ID || '';
        token = process.env.ULTRAMSG_STAFF_TOKEN || '';
    }

    if (!instanceId || !token) {
      return NextResponse.json({ success: false, error: `API credentials missing for target: ${target}` }, { status: 500 });
    }

    const formattedPhone = phone.startsWith('+') ? phone : `+${phone}`;
    const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;

    const params = new URLSearchParams();
    params.append('token', token);
    params.append('to', formattedPhone);
    params.append('body', message);

    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    const data = await res.json();

    if (!res.ok) {
        return NextResponse.json({ success: false, error: data }, { status: res.status });
    }

    return NextResponse.json({ success: true, data });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}