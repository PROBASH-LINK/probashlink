import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

// আপনার টেস্ট করা API Key
const API_KEY = "AIzaSyARnJuXWlkkPhuQYfxBl12Xm7gfsBQiNjs";

export async function POST(req: Request) {
  try {
    const genAI = new GoogleGenerativeAI(API_KEY);

    // 🔴 FINAL FIX: আপনার টার্মিনাল লিস্ট থেকে পাওয়া লেটেস্ট মডেলের নাম বসালাম
    const model = genAI.getGenerativeModel({ 
        model: "gemini-2.5-flash", 
        generationConfig: { responseMimeType: "application/json" }
    });

    const formData = await req.formData();
    const type = formData.get("type") as string;
    
    console.log("🚀 Request Type:", type);

    let result;

    // === ১. ভয়েস ইনপুট ===
    if (type === "voice") {
        const audioFile = formData.get("audio") as File;
        
        if (!audioFile) {
            return NextResponse.json({ success: false, message: "No audio file found" });
        }

        const arrayBuffer = await audioFile.arrayBuffer();
        const base64Audio = Buffer.from(arrayBuffer).toString("base64");
        
        // MimeType ফিক্স
        let mimeType = audioFile.type || "audio/webm";
        if (mimeType.includes(";")) mimeType = mimeType.split(";")[0];

        // অডিও প্রম্পট
        result = await model.generateContent([
            `Listen to this audio. Extract details: Name, Age, Profession, Experience.
             If any info is missing, write "Not mentioned".
             Return strictly valid JSON:
             {
                "english": { "name": "...", "age": "...", "profession": "...", "experience": "..." },
                "arabic": { "name": "...", "age": "...", "profession": "...", "experience": "..." },
                "bengali": { "name": "...", "age": "...", "profession": "...", "experience": "..." }
             }`,
            { inlineData: { mimeType: mimeType, data: base64Audio } }
        ]);

    } 
    // === ২. ম্যানুয়াল ইনপুট ===
    else {
        const manualDataStr = formData.get("manualData") as string;
        const manualData = JSON.parse(manualDataStr);

        console.log("✍️ Processing Manual Data...");

        result = await model.generateContent(`
            Translate user data to JSON Resume (English, Arabic, Bengali).
            User Data: Name: ${manualData.name}, Age: ${manualData.age}, Profession: ${manualData.profession}, Experience: ${manualData.experience}.
            
            Return strictly valid JSON:
            {
                "english": { "name": "...", "age": "...", "profession": "...", "experience": "..." },
                "arabic": { "name": "...", "age": "...", "profession": "...", "experience": "..." },
                "bengali": { "name": "...", "age": "...", "profession": "...", "experience": "..." }
            }
        `);
    }

    const responseText = result.response.text();
    console.log("✅ Success! AI Response generated.");

    return NextResponse.json({ success: true, resume: JSON.parse(responseText) });

  } catch (error: any) {
    console.error("🔴 SERVER ERROR:", error);
    
    return NextResponse.json({ 
        success: false, 
        message: "Error: " + error.message 
    }, { status: 500 });
  }
}