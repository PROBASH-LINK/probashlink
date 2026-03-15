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
}import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const phone = body.phone;
    const message = body.message;
    let target = body.target || 'staff'; 

    if (!phone || !message) {
      return NextResponse.json({ success: false, error: 'Phone and message required' }, { status: 400 });
    }

    // 🎯 ১০০% কনফার্মেশন ফিক্স: 
    // মেসেজে যদি "Lead", "লিড" বা "New Lead" লেখা থাকে, তবে জোরপূর্বক কাস্টমার ইনস্ট্যান্স ব্যবহার করবে!
    // এটি ব্রাউজার ক্যাশ বা Supabase Webhook জনিত যেকোনো সমস্যা দূর করে দিবে।
    if (message.includes('New Lead') || message.includes('লিড') || message.includes('Lead Assigned')) {
        target = 'customer';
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

    return NextResponse.json({ success: true, data, target_used: target });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}