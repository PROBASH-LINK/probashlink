import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const VERIFY_TOKEN = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'my_secret_token_123';
const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || 'EAAYifryP83oBR6MCduXKUxKeYM5HIDAqeCdZBqtzyxeOf1zJMuQZAExg7Wf628kaGVgup0JuIjlHl2p1tg7yZBh2UUx26AMCSl1ckZBZCdN8PHE9cVgjZBo7POKaj5WZAO9m88CZA30qcl0IGWb1QSZAFO3ZCwqyDXVBOTP234HUQuHgyqhKN5HRki9q0bzyzI7h2CSQZDZD';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '1242271578963169';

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

// ২. ইনকামিং মেসেজ ও ডেলিভারি স্ট্যাটাস রিসিভ (POST)
export async function POST(req: Request) {
  try {
    const body = await req.json();

    // শুধুমাত্র WhatsApp Business এর ইভেন্ট প্রসেস করবে
    if (body.object !== 'whatsapp_business_account') {
      return NextResponse.json({ status: 'ignored' });
    }

    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;

    // A. মেসেজ ডেলিভারি / সিন স্ট্যাটাস আপডেট
    if (value?.statuses && value.statuses.length > 0) {
      const statusUpdate = value.statuses[0];
      const metaMsgId = statusUpdate.id;
      const status = statusUpdate.status; // 'sent', 'delivered', 'read', 'failed'

      await supabase
        .from('whatsapp_messages')
        .update({ status })
        .eq('meta_message_id', metaMsgId);

      return NextResponse.json({ success: true });
    }

    // B. কাস্টমারের পাঠানো মেসেজ প্রসেসিং
    if (value?.messages && value.messages.length > 0) {
      const message = value.messages[0];
      const rawPhone = message.from; // e.g. "88017XXXXXXXX"
      const cleanPhone = rawPhone.replace(/\D/g, ''); // নিশ্চিত কোনো চিহ্ন থাকবে না
      const contactName = value.contacts?.[0]?.profile?.name || cleanPhone;
      const metaMessageId = message.id;

      let content = '';
      const messageType = message.type;
      let mediaUrl = null;

      if (messageType === 'text') {
        content = message.text?.body || '';
      } else if (messageType === 'image') {
        content = message.image?.caption || '[📷 Photo / ছবি পাঠানো হয়েছে]';
      } else if (messageType === 'document') {
        content = message.document?.filename || '[📄 Document / ফাইল পাঠানো হয়েছে]';
      } else if (messageType === 'audio' || messageType === 'voice') {
        content = '[🎙️ Voice Message / অডিও বার্তা]';
      } else if (messageType === 'video') {
        content = '[🎥 Video / ভিডিও পাঠানো হয়েছে]';
      } else if (messageType === 'location') {
        content = `[📍 Location: Lat ${message.location?.latitude}, Long ${message.location?.longitude}]`;
      } else {
        content = `[${messageType} message]`;
      }

      console.log(`📩 Incoming WhatsApp from: ${cleanPhone} (${contactName}) - ${content}`);

      // ১. কনভারসেশন রেকর্ড তৈরি বা আপডেট করা
      const { data: convData, error: convErr } = await supabase
        .from('whatsapp_conversations')
        .upsert(
          {
            phone_number: cleanPhone,
            contact_name: contactName,
            last_message: content,
            last_message_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          },
          { onConflict: 'phone_number' }
        )
        .select()
        .single();

      if (convErr || !convData) {
        console.error('Database Conversation Error:', convErr);
        throw convErr;
      }

      // ২. মেসেজ টেবিলে ইনসার্ট করা
      const { error: msgErr } = await supabase.from('whatsapp_messages').insert({
        conversation_id: convData.id,
        sender_type: 'customer',
        sender_name: contactName,
        message_type: messageType,
        content: content,
        media_url: mediaUrl,
        status: 'delivered',
        meta_message_id: metaMessageId
      });

      if (msgErr) {
        console.error('Database Message Insert Error:', msgErr);
        throw msgErr;
      }

      // ৩. যদি AI চালু থাকে এবং কাস্টমার টেক্সট পাঠায় ➔ AI অটো-রিপ্লাই
      if (convData.is_ai_active && messageType === 'text') {
        const aiPrompt = `You are a helpful customer support representative for AL ISLAH INTERNATIONAL (RL-1628), a trusted recruiting and visa agency in Bangladesh. Answer in 2 short, polite Bengali sentences. User says: "${content}"`;

        if (process.env.OPENAI_API_KEY) {
          try {
            const aiRes = await fetch('https://api.openai.com/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [{ role: 'system', content: aiPrompt }]
              })
            });
            const aiData = await aiRes.json();
            const aiReplyText = aiData.choices?.[0]?.message?.content;

            if (aiReplyText) {
              const metaSend = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to: cleanPhone,
                  type: 'text',
                  text: { body: aiReplyText }
                })
              });
              const sentData = await metaSend.json();

              await supabase.from('whatsapp_messages').insert({
                conversation_id: convData.id,
                sender_type: 'ai',
                sender_name: 'AI Agent',
                message_type: 'text',
                content: aiReplyText,
                status: 'sent',
                meta_message_id: sentData?.messages?.[0]?.id
              });

              await supabase
                .from('whatsapp_conversations')
                .update({ last_message: aiReplyText, last_message_at: new Date().toISOString() })
                .eq('id', convData.id);
            }
          } catch (aiErr) {
            console.error('AI Auto-reply error:', aiErr);
          }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Webhook Runtime Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}