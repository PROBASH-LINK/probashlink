import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const VERIFY_TOKEN = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'my_secret_token_2320';
const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

// 🎯 নম্বর নরম্যালাইজার
export function normalizePhone(rawPhone: string): string {
  if (!rawPhone) return '';
  let digits = rawPhone.replace(/\D/g, '');

  if (digits.startsWith('01') && digits.length === 11) return '88' + digits;
  if (digits.startsWith('8801') && digits.length === 13) return digits;
  if (digits.startsWith('05') && digits.length === 10) return '966' + digits.slice(1);
  if (digits.startsWith('5') && digits.length === 9) return '966' + digits;
  if (digits.startsWith('9665') && digits.length === 12) return digits;

  return digits;
}

// ১. মেটা ওয়েবহুক ভেরিফিকেশন (GET)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Meta Webhook Verified Successfully!');
    return new Response(challenge, { status: 200 });
  }

  return new Response('Forbidden', { status: 403 });
}

// ২. ইনকামিং মেসেজ প্রসেসিং (POST)
export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (body.object !== 'whatsapp_business_account') {
      return NextResponse.json({ status: 'ignored' }, { status: 200 });
    }

    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;

    // A. স্ট্যাটাস আপডেট (Sent, Delivered, Read)
    if (value?.statuses && value.statuses.length > 0) {
      const statusUpdate = value.statuses[0];
      await supabase
        .from('whatsapp_messages')
        .update({ status: statusUpdate.status })
        .eq('meta_message_id', statusUpdate.id);

      return NextResponse.json({ success: true }, { status: 200 });
    }

    // B. ইনকামিং মেসেজ
    if (value?.messages && value.messages.length > 0) {
      const message = value.messages[0];
      const rawPhone = message.from;
      const cleanPhone = normalizePhone(rawPhone);
      const profileName = value.contacts?.[0]?.profile?.name || cleanPhone;
      const metaMessageId = message.id;
      const messageType = message.type;

      let content = '';
      if (messageType === 'text') content = message.text?.body || '';
      else if (messageType === 'image') content = message.image?.caption || '[📷 Photo / ছবি]';
      else if (messageType === 'document') content = message.document?.filename || '[📄 Document / ফাইল]';
      else if (messageType === 'audio' || messageType === 'voice') content = '[🎙️ Voice Note / অডিও]';
      else if (messageType === 'video') content = '[🎥 Video / ভিডিও]';
      else content = `[${messageType} message]`;

      console.log(`📩 New message from ${cleanPhone}: ${content}`);

      // ডাটাবেজে কনভারসেশন সেভ বা আপডেট
      let resolvedContactName = profileName;
      const searchSuffix = cleanPhone.slice(-10);

      try {
        const { data: leadMatch } = await supabase
          .from('leads')
          .select('name')
          .ilike('mobile', `%${searchSuffix}%`)
          .maybeSingle();

        if (leadMatch?.name) resolvedContactName = `${leadMatch.name} (Lead)`;
      } catch (e) {
        console.error('Lookup error:', e);
      }

      const { data: convData, error: convErr } = await supabase
        .from('whatsapp_conversations')
        .upsert(
          {
            phone_number: cleanPhone,
            contact_name: resolvedContactName,
            last_message: content,
            last_message_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          },
          { onConflict: 'phone_number' }
        )
        .select()
        .single();

      if (convErr) {
        console.error('Conversation save error:', convErr);
      } else if (convData) {
        await supabase.from('whatsapp_messages').insert({
          conversation_id: convData.id,
          sender_type: 'customer',
          sender_name: resolvedContactName,
          message_type: messageType,
          content: content,
          status: 'delivered',
          meta_message_id: metaMessageId
        });
      }
    }

    // মেটাকে সাথে সাথে ২০০ ওকে রেসপন্স পাঠানো
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    console.error('Webhook POST Error:', error);
    // মেটাকে ২০০ পাঠানো উচিত যাতে রিট্রাই করে সার্ভারকে ব্লক না করে
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}