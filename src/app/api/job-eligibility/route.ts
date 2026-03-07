import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

// আপনার টেস্ট করা API Key
const API_KEY = "AIzaSyARnJuXWlkkPhuQYfxBl12Xm7gfsBQiNjs";

export async function POST(req: Request) {
  try {
    const genAI = new GoogleGenerativeAI(API_KEY);
    
    // লেটেস্ট মডেল ব্যবহার করা হচ্ছে
    const model = genAI.getGenerativeModel({ 
        model: "gemini-2.5-flash", 
        generationConfig: { responseMimeType: "application/json" }
    });

    const { age, height, weight, skill } = await req.json();

    console.log("🔍 Checking Eligibility:", { age, height, weight, skill });

    const prompt = `
      Act as a Saudi Arabia Visa Recruitment Expert for Bangladeshi workers.
      Analyze the candidate profile:
      - Age: ${age} years
      - Height: ${height} feet
      - Weight: ${weight} kg
      - Skill/Experience: ${skill}

      Based on current Saudi labor market demands (2025-26), suggest the BEST suitable job role.
      Logic:
      - Heavy labor needs good height/weight and young age.
      - Drivers need driving skills.
      - Houseboy/Cleaner fits average build.
      
      Return strictly valid JSON in BENGALI language:
      {
        "role": "Suggested Job Title (in Bangla)",
        "match_percentage": "80%",
        "salary_range": "Estimated Salary in Saudi Riyal (e.g. 1000-1200 SAR)",
        "reasoning": "Why this job fits them (in Bangla, 1 sentence)",
        "advice": "One tip to get this job (in Bangla)"
      }
    `;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    return NextResponse.json({ success: true, data: JSON.parse(responseText) });

  } catch (error: any) {
    console.error("🔴 JOB ELIGIBILITY ERROR:", error);
    return NextResponse.json({ 
        success: false, 
        message: "Server Error: " + error.message 
    }, { status: 500 });
  }
}