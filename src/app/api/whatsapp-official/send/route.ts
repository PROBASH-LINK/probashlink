import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { normalizePhone } from '@/app/api/whatsapp-official/route';

export async function POST(req: Request) {
  try {
    const { conversation_id, phone_number, message_text, sender_name } = await req.json();

    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!accessToken || !phoneNumberId) {
      return NextResponse.json({
        success: false,
        error: 'Missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID in env.'
      }, { status: 400 });
    }

    if (!phone_number || !message_text) {
      return NextResponse.json({
        success: false,
        error: 'Phone number and message text are required.'
      }, { status: 400 });
    }

    const normalizedPhone = normalizePhone(phone_number);

    // মেটা ক্লাউড এপিআই মেসেজ সেন্ড
    const metaResponse = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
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

    // মেটা এপিআই এরর দিলে তা স্পষ্টভাবে জানানো
    if (!metaResponse.ok) {
      console.error('Meta Send Error Full Response:', metaData);
      return NextResponse.json({
        success: false,
        error: metaData.error?.message || 'Meta API Error',
        meta_code: metaData.error?.code,
        meta_subcode: metaData.error?.error_subcode,
        details: metaData.error?.error_data?.details || 'Check token validity or 24h messaging limit.'
      }, { status: 400 });
    }

    const metaMessageId = metaData.messages?.[0]?.id;

    // ডাটাবেজ আপডেট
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
    console.error('Send Route Server Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}