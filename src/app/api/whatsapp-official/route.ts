import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// 🎯 এনভায়রনমেন্ট ভেরিয়েবল থেকে টোকেন নেওয়া হচ্ছে (নতুন টোকেন দিয়ে আপডেট করা হয়েছে)
const VERIFY_TOKEN = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'my_secret_token_2320';
const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || 'EAAYifryP83oBSjEcmscu3TlpJWDz1uCa5eIOaxAlZCH9qVZASaoZCeKFCKTd2gHHLRvqU8ERjYKg7gjY5UNPXOZB4zmGmJm9aMX6nbuUYd09pNLc3IQMjhzTN9SXkZCZCj0wzpUXJoGX7vZAHXiq3coNZCzwxi40RlFUQD0ek8EiAye7dxfVAyMm3FvdqNirOtPXrwZDZD';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '1245814705293016';

// 🎯 ইউনিভার্সাল ফোন নম্বর নরম্যালাইজার
export function normalizePhone(rawPhone: string): string {
  if (!rawPhone) return '';
  let digits = rawPhone.replace(/\D/g, ''); // সব চিহ্ন ও স্পেস বাদ

  // বাংলাদেশ নম্বর ফরম্যাটিং
  if (digits.startsWith('01') && digits.length === 11) {
    return '88' + digits; // 01712345678 -> 8801712345678
  }
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits;
  }

  // সৌদি আরব নম্বর ফরম্যাটিং
  if (digits.startsWith('05') && digits.length === 10) {
    return '966' + digits.slice(1); // 0545267691 -> 966545267691
  }
  if (digits.startsWith('5') && digits.length === 9) {
    return '966' + digits;
  }
  if (digits.startsWith('9665') && digits.length === 12) {
    return digits;
  }

  return digits;
}

// ১. মেটা ওয়েবহুক ভেরিফিকেশন (GET Request)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Meta Webhook Verified Successfully with token:', token);
    return new Response(challenge, { status: 200 });
  }

  return new Response('Forbidden', { status: 403 });
}

// ২. ইনকামিং মেসেজ ও ডেলিভারি স্ট্যাটাস রিসিভ (POST Request)
export async function POST(req: Request) {
  try {
    const body = await req.json();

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
      const rawPhone = message.from;
      const cleanPhone = normalizePhone(rawPhone);
      const profileName = value.contacts?.[0]?.profile?.name || cleanPhone;
      const metaMessageId = message.id;

      let content = '';
      const messageType = message.type;
      let mediaUrl = null;

      if (messageType === 'text') {
        content = message.text?.body || '';
      } else if (messageType === 'image') {
        content = message.image?.caption || '[📷 Photo / ছবি]';
      } else if (messageType === 'document') {
        content = message.document?.filename || '[📄 Document / ফাইল]';
      } else if (messageType === 'audio' || messageType === 'voice') {
        content = '[🎙️ Voice Note / অডিও বার্তা]';
      } else if (messageType === 'video') {
        content = '[🎥 Video / ভিডিও]';
      } else if (messageType === 'location') {
        content = `[📍 Location: ${message.location?.latitude}, ${message.location?.longitude}]`;
      } else {
        content = `[${messageType} message]`;
      }

      console.log(`📩 Incoming message from ${cleanPhone}: ${content}`);

      // ৩. ডাটাবেজ থেকে কাস্টমার বা স্টাফের নাম খোঁজা
      let resolvedContactName = profileName || cleanPhone;
      const searchSuffix = cleanPhone.slice(-10);

      const { data: leadMatch } = await supabase
        .from('leads')
        .select('name')
        .ilike('mobile', `%${searchSuffix}%`)
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (leadMatch?.name) {
        resolvedContactName = `${leadMatch.name} (Lead)`;
      } else {
        const { data: ppMatch } = await supabase
          .from('passport_list')
          .select('name')
          .or(`mobile.ilike.%${searchSuffix}%,whatsapp_no.ilike.%${searchSuffix}%`)
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (ppMatch?.name) {
          resolvedContactName = `${ppMatch.name} (Client)`;
        } else {
          const { data: staffMatch } = await supabase
            .from('staff_list')
            .select('name')
            .ilike('phone', `%${searchSuffix}%`)
            .maybeSingle();

          if (staffMatch?.name) {
            resolvedContactName = `${staffMatch.name} (Staff)`;
          }
        }
      }

      // ৪. কনভারসেশন টেবিলে সেভ/আপডেট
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

      if (convErr || !convData) throw convErr;

      // ৫. মেসেজ টেবিলে সেভ
      const { error: msgErr } = await supabase.from('whatsapp_messages').insert({
        conversation_id: convData.id,
        sender_type: 'customer',
        sender_name: resolvedContactName,
        message_type: messageType,
        content: content,
        media_url: mediaUrl,
        status: 'delivered',
        meta_message_id: metaMessageId
      });

      if (msgErr) throw msgErr;

      // ৬. AI সক্রিয় থাকলে অটো-রিপ্লাই দেওয়া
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
    console.error('Webhook Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}