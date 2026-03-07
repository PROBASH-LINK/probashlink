import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

// আপনার টেস্ট করা API Key (যেটা Resume Builder এ কাজ করেছে)
const API_KEY = "AIzaSyARnJuXWlkkPhuQYfxBl12Xm7gfsBQiNjs";

export async function POST(req: Request) {
  try {
    const genAI = new GoogleGenerativeAI(API_KEY);
    const { topic, type } = await req.json();

    // 🔴 FIX: আপনার অ্যাকাউন্টে কাজ করা লেটেস্ট মডেলটি ব্যবহার করছি
    const model = genAI.getGenerativeModel({ 
        model: "gemini-2.5-flash", 
        generationConfig: { responseMimeType: "application/json" }
    });

    console.log(`🇸🇦 Arabic Coach Request: Topic="${topic}", Type="${type}"`);

    let prompt = "";

    if (type === 'lesson') {
        prompt = `
          You are a friendly Saudi Arabic Tutor for Bangladeshi workers.
          Topic: "${topic}"
          
          Teach exactly 5 useful sentences in "Saudi Colloquial Arabic" (NOT Modern Standard Arabic/Fusha).
          Provide Bangla pronunciation and meaning.
          
          Return strictly valid JSON:
          {
            "sentences": [
              {
                "arabic": "write in arabic script",
                "bangla_pronunciation": "write pronunciation in bangla script",
                "bangla_meaning": "meaning in bangla"
              }
            ]
          }
        `;
    } else {
        prompt = `
          Create a simple multiple-choice quiz about Saudi Arabic for a Bengali worker.
          Topic: "${topic}"
          
          Return strictly valid JSON:
          {
            "question": "Question in Bangla",
            "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
            "correct_answer": "The correct option string from the options array",
            "explanation": "Brief explanation in Bangla"
          }
        `;
    }

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    console.log("✅ Arabic Lesson Generated!");

    return NextResponse.json({ success: true, data: JSON.parse(responseText) });

  } catch (error: any) {
    console.error("🔴 ARABIC COACH ERROR:", error);
    return NextResponse.json({ 
        success: false, 
        message: "Server Error: " + error.message 
    }, { status: 500 });
  }
}