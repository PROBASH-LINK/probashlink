// ফাইল পাথ: src/app/api/send-whatsapp/route.ts
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    // target 'staff' অথবা 'customer' রিসিভ করবে (ডিফল্ট 'staff')
    const { phone, message, target = 'staff' } = await request.json();

    if (!phone || !message) {
      return NextResponse.json({ success: false, error: 'Phone and message required' }, { status: 400 });
    }

    // টার্গেট অনুযায়ী Instance ID এবং Token সিলেক্ট করা
    const instanceId = target === 'customer' 
        ? process.env.ULTRAMSG_CUSTOMER_INSTANCE_ID 
        : process.env.ULTRAMSG_STAFF_INSTANCE_ID;

    const token = target === 'customer' 
        ? process.env.ULTRAMSG_CUSTOMER_TOKEN 
        : process.env.ULTRAMSG_STAFF_TOKEN;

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