"use server";

export async function sendSmsOTP(mobile: string, code: string) {
  const apiKey = "HQhy3vfn2LSgTHE8RSSw";
  const senderId = "8809648904790";
  
  // ফরম্যাট: ব্র্যান্ড নেম বা ওয়েবসাইট
  const message = `Your Website OTP is ${code}`; 

  let formattedNumber = mobile;
  if (!formattedNumber.startsWith("88")) {
    formattedNumber = "88" + formattedNumber;
  }

  // HTTP ব্যবহার করা হচ্ছে (BulkSMSBD এর জন্য)
  const url = `http://bulksmsbd.net/api/smsapi?api_key=${apiKey}&type=text&number=${formattedNumber}&senderid=${senderId}&message=${encodeURIComponent(message)}`;

  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
    });

    const resultText = await response.text(); 
    console.log("SMS API Response:", resultText);

    // ১. প্রথমে চেষ্টা করি JSON হিসেবে পড়ার
    try {
        const jsonResponse = JSON.parse(resultText);
        
        // যদি response_code 202 হয়, তার মানে সফল
        if (jsonResponse.response_code === 202) {
            return { success: true };
        }
        
        // যদি success_message থাকে এবং error_message খালি থাকে
        if (jsonResponse.success_message && !jsonResponse.error_message) {
            return { success: true };
        }

        // যদি API থেকে নির্দিষ্ট এরর আসে
        if (jsonResponse.error_message) {
             return { success: false, message: `Gateway Error: ${jsonResponse.error_message}` };
        }
    } catch (e) {
        // যদি JSON না হয়, তখন সাধারণ টেক্সট চেক
        if (resultText.toLowerCase().includes("error") || resultText.toLowerCase().includes("invalid")) {
             return { success: false, message: `Gateway Error: ${resultText}` };
        }
    }

    if (response.ok) {
       return { success: true };
    } else {
       return { success: false, message: `Network Error: ${response.status}` };
    }

  } catch (error: any) {
    console.error("SMS Code Error:", error);
    return { success: false, message: `System Error: ${error.message}` };
  }
}