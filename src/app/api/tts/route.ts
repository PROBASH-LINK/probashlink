import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { text } = await req.json();

    if (!text) {
      return NextResponse.json({ error: "No text provided" }, { status: 400 });
    }

    // আপনার এনভায়রনমেন্ট ভেরিয়েবল থেকে API Key নেওয়া হচ্ছে
    const apiKey = process.env.GOOGLE_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json({ error: "API Key is missing" }, { status: 500 });
    }

    // Google REST API URL
    const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`;

    const requestBody = {
      input: { text: text },
      voice: { 
        languageCode: "bn-IN", 
        name: "bn-IN-Wavenet-A" // এটি গুগলের প্রিমিয়াম রিয়ালিস্টিক ভয়েস
      },
      audioConfig: { 
        audioEncoding: "MP3",
        speakingRate: 0.95, // কথা বলার গতি (১ এর কম হলে একটু ধীরে ও স্পষ্ট বলবে)
        pitch: 0 
      },
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || "Google API Error");
    }

    const data = await response.json();
    
    // অডিও বাফার ফ্রন্টএন্ডে পাঠানো
    return NextResponse.json({ audioContent: data.audioContent });

  } catch (error: any) {
    console.error("Google TTS Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}