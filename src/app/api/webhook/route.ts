import { NextResponse } from 'next/server';
import { supabase } from "@/lib/supabase";
import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';

// 🟢 AI Providers Setup
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || "" });
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

// 🟢 UltraMsg Credentials
const INSTANCE_ID = 'instance165313'; 
const TOKEN = 'j4wmrhbthtv5m0w5'; 

// 🟢 UltraMsg দিয়ে মেসেজ পাঠানোর ফাংশন
const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const payload = { token: TOKEN, to: phone, body: text };
        await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify(payload) 
        });
    } catch(e) { console.error("Send Error:", e); }
};

// 🟢 Smart AI Switching Logic (OpenAI vs AI Studio)
const getSmartAIResponse = async (userMessage: string) => {
    const systemPrompt = "You are a helpful customer support agent for Al Islah International (a travel and visa agency in Bangladesh). Always reply in clear, professional, and friendly Bengali. Keep answers short and precise.";
    
    // .env থেকে চেক করবে কোনটি অ্যাক্টিভ আছে (ডিফল্ট: gemini)
    const provider = process.env.ACTIVE_AI_PROVIDER || "gemini"; 

    try {
        if (provider === "gemini") {
            // 🚀 Google AI Studio (Gemini)
            const model = genAI.getGenerativeModel({ 
                model: "gemini-1.5-flash", // Fast & Cost Effective
                systemInstruction: systemPrompt 
            });
            const result = await model.generateContent(userMessage);
            return result.response.text();
            
        } else {
            // 🚀 OpenAI (ChatGPT)
            const aiResponse = await openai.chat.completions.create({
                model: "gpt-4o-mini",
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userMessage }
                ],
                temperature: 0.7,
                max_tokens: 150,
            });
            return aiResponse.choices[0].message.content;
        }
    } catch (error) {
        console.error(`AI Generation Error (${provider}):`, error);
        return "দুঃখিত, আমি এই মুহূর্তে সিস্টেম আপডেটের কারণে উত্তর দিতে পারছি না। দয়া করে আমাদের হেল্পলাইনে কল করুন।";
    }
};

export async function POST(req: Request) {
    try {
        const body = await req.json();
        
        // UltraMsg থেকে আসা ডাটা (শুধুমাত্র ইনকামিং মেসেজ রিসিভ করবে)
        if (!body.data || body.data.fromMe || body.data.type !== 'chat') {
            return NextResponse.json({ success: true });
        }

        const incomingMsg = body.data.body;
        const senderPhone = body.data.from.split('@')[0]; // e.g., 88017XXXXXXXX
        const senderName = body.data.pushname || "Customer";

        // ১. কাস্টমার ডাটাবেজ আপডেট করা
        await supabase.from('ai_customers').upsert({ 
            phone_number: senderPhone, 
            name: senderName, 
            last_interaction: new Date().toISOString() 
        }, { onConflict: 'phone_number' });

        // ২. ইউজারের মেসেজ চ্যাট হিস্ট্রিতে সেভ করা
        await supabase.from('ai_chat_logs').insert({ 
            customer_phone: senderPhone, 
            message_type: 'incoming', 
            message_text: incomingMsg 
        });

        let finalReply = "";

        // ৩. কাস্টম রিপ্লাই চেক করা (আগে দেখবে ডাটাবেজে ম্যানুয়াল রিপ্লাই সেট করা আছে কি না)
        const { data: customReplies } = await supabase
            .from('ai_custom_replies')
            .select('keyword, reply_text')
            .eq('is_active', true);

        if (customReplies) {
            const matchedReply = customReplies.find(reply => incomingMsg.toLowerCase().includes(reply.keyword.toLowerCase()));
            if (matchedReply) {
                finalReply = matchedReply.reply_text;
            }
        }

        // ৪. কাস্টম রিপ্লাই না পেলে ডাইনামিক AI (Gemini / OpenAI) দিয়ে জেনারেট করা
        if (!finalReply) {
            finalReply = await getSmartAIResponse(incomingMsg) || "দুঃখিত, আমি এই মুহূর্তে বুঝতে পারছি না।";
        }

        // ৫. WhatsApp এ রিপ্লাই পাঠানো
        await sendUltraMsgText("+" + senderPhone, finalReply);

        // ৬. পাঠানো মেসেজ চ্যাট হিস্ট্রিতে সেভ করা
        await supabase.from('ai_chat_logs').insert({ 
            customer_phone: senderPhone, 
            message_type: 'outgoing', 
            message_text: finalReply 
        });

        return NextResponse.json({ success: true });

    } catch (error: any) {
        console.error("Webhook processing error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}