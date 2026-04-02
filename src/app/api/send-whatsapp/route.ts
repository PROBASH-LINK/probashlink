import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const phone = body.phone;
    const message = body.message;
    let target = body.target || 'staff'; 

    if (!phone || !message) {
      return NextResponse.json({ success: false, error: 'Phone and message required' }, { status: 400 });
    }

    // 🎯 Bulk Marketing অথবা Lead সংক্রান্ত মেসেজ হলে জোরপূর্বক 'customer' (01901883400) ব্যবহার করবে!
    if (message.includes('New Lead') || message.includes('লিড') || message.includes('Lead Assigned') || body.isBulkCampaign) {
        target = 'customer';
    }

    let instanceId = '';
    let token = '';

    // 🚀 লজিক: টার্গেট অনুযায়ী আলাদা আলাদা নাম্বার (Instance) সিলেক্ট করবে
    if (target === 'customer') {
        // কাস্টমার বা বাল্ক মার্কেটিং হলে 01901883400 এর একাউন্ট
        instanceId = process.env.ULTRAMSG_CUSTOMER_INSTANCE_ID || '';
        token = process.env.ULTRAMSG_CUSTOMER_TOKEN || '';
    } else {
        // স্টাফের সাধারণ মেসেজ হলে 01929441286 এর একাউন্ট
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

    return NextResponse.json({ success: true, data, target_used: target });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}