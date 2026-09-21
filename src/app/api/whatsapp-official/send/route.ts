import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || 'EAAYifryP83oBR6MCduXKUxKeYM5HIDAqeCdZBqtzyxeOf1zJMuQZAExg7Wf628kaGVgup0JuIjlHl2p1tg7yZBh2UUx26AMCSl1ckZBZCdN8PHE9cVgjZBo7POKaj5WZAO9m88CZA30qcl0IGWb1QSZAFO3ZCwqyDXVBOTP234HUQuHgyqhKN5HRki9q0bzyzI7h2CSQZDZD';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '1242271578963169';

export async function POST(req: Request) {
  try {
    const { conversation_id, phone_number, message_text, sender_name } = await req.json();

    if (!phone_number || !message_text) {
      return NextResponse.json({ success: false, error: 'Phone number and message text are required.' }, { status: 400 });
    }

    let cleanPhone = phone_number.replace(/\D/g, '');
    if (cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

    // ১. মেটা ক্লাউড এপিআই কল
    const metaResponse = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanPhone,
        type: 'text',
        text: { body: message_text }
      })
    });

    const metaData = await metaResponse.json();

    if (!metaResponse.ok) {
      return NextResponse.json({ 
        success: false, 
        error: metaData.error?.message || 'Meta API Error. (Note: Message beyond 24hr window requires approved Template)' 
      }, { status: 400 });
    }

    const metaMessageId = metaData.messages?.[0]?.id;

    // ২. কনভারসেশন খুঁজে বের করা বা তৈরি করা
    let convId = conversation_id;
    if (!convId) {
      const { data: conv } = await supabase
        .from('whatsapp_conversations')
        .select('id')
        .eq('phone_number', cleanPhone)
        .maybeSingle();

      if (conv) {
        convId = conv.id;
      } else {
        const { data: newConv } = await supabase
          .from('whatsapp_conversations')
          .insert({
            phone_number: cleanPhone,
            contact_name: cleanPhone,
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