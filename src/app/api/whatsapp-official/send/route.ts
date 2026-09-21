import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { normalizePhone } from '@/app/api/whatsapp-official/route';

const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || 'EAAYifryP83oBSjEcmscu3TlpJWDz1uCa5eIOaxAlZCH9qVZASaoZCeKFCKTd2gHHLRvqU8ERjYKg7gjY5UNPXOZB4zmGmJm9aMX6nbuUYd09pNLc3IQMjhzTN9SXkZCZCj0wzpUXJoGX7vZAHXiq3coNZCzwxi40RlFUQD0ek8EiAye7dxfVAyMm3FvdqNirOtPXrwZDZD';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '1245814705293016';

export async function POST(req: Request) {
  try {
    const { conversation_id, phone_number, message_text, sender_name } = await req.json();

    if (!phone_number || !message_text) {
      return NextResponse.json({ success: false, error: 'Phone number and message text are required.' }, { status: 400 });
    }

    // 🎯 নম্বর পারফেক্ট মেটা ফরম্যাটে রূপান্তর
    const normalizedPhone = normalizePhone(phone_number);

    // ১. মেটা ক্লাউড এপিআই দিয়ে মেসেজ সেন্ড
    const metaResponse = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizedPhone,
        type: 'text',
        text: { body: message_text }
      })
    });

    const metaData = await metaResponse.json();

    if (!metaResponse.ok) {
      return NextResponse.json({ 
        success: false, 
        error: metaData.error?.message || 'Meta API Error. (Check display name or 24h window)' 
      }, { status: 400 });
    }

    const metaMessageId = metaData.messages?.[0]?.id;

    // ২. কনভারসেশন খুঁজে বের করা
    let convId = conversation_id;
    if (!convId) {
      const { data: conv } = await supabase
        .from('whatsapp_conversations')
        .select('id')
        .eq('phone_number', normalizedPhone)
        .maybeSingle();

      if (conv) {
        convId = conv.id;
      } else {
        const { data: newConv } = await supabase
          .from('whatsapp_conversations')
          .insert({
            phone_number: normalizedPhone,
            contact_name: normalizedPhone,
            last_message: message_text,
            last_message_at: new Date().toISOString()
          })
          .select()
          .single();
        convId = newConv?.id;
      }
    }

    // ৩. ডাটাবেজে মেসেজ সেভ
    if (convId) {
      await supabase.from('whatsapp_messages').insert({
        conversation_id: convId,
        sender_type: 'human_agent',
        sender_name: sender_name || 'Staff',
        message_type: 'text',
        content: message_text,
        status: 'sent',
        meta_message_id: metaMessageId
      });

      await supabase
        .from('whatsapp_conversations')
        .update({
          last_message: message_text,
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', convId);
    }

    return NextResponse.json({ success: true, meta_id: metaMessageId });
  } catch (error: any) {
    console.error('Send Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}