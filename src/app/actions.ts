"use server";

import { createClient } from "@supabase/supabase-js";

// Supabase Client Initialization
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// 1. SMS Sending Function
export async function sendSmsOTP(mobile: string, code: string) {
  const apiKey = "HQhy3vfn2LSgTHE8RSSw";
  const senderId = "8809648904790";
  
  const message = `Your Website OTP is ${code}`; 

  let formattedNumber = mobile;
  if (!formattedNumber.startsWith("88")) {
    formattedNumber = "88" + formattedNumber;
  }

  const url = `http://bulksmsbd.net/api/smsapi?api_key=${apiKey}&type=text&number=${formattedNumber}&senderid=${senderId}&message=${encodeURIComponent(message)}`;

  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
    });

    const resultText = await response.text(); 
    
    try {
        const jsonResponse = JSON.parse(resultText);
        
        if (jsonResponse.response_code === 202) {
            return { success: true };
        }
        
        if (jsonResponse.success_message && !jsonResponse.error_message) {
            return { success: true };
        }

        if (jsonResponse.error_message) {
             return { success: false, message: `Gateway Error: ${jsonResponse.error_message}` };
        }
    } catch (e) {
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

// 2. Lead Creation & Staff Assignment Function
export async function createLeadWithStaffAssignment(data: {
  name: string;
  mobile: string;
  city: string;
  country: string;
  trade: string;
  source: string;
}) {
  try {
    let assignedUser = "admin";
    let assignedName = "Al Islah Support";
    let assignedPhone = "01964716016"; // ডিফল্ট বা এডমিন নাম্বার

    // === FIXED: Fetching Name and Phone along with Username ===
    const { data: staffList } = await supabase
      .from('staff_list')
      .select('username, name, phone') // এখানে ফোন নাম্বার আনা হচ্ছে
      .eq('role', 'Staff');

    if (staffList && staffList.length > 0) {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      
      const { data: recentLeads } = await supabase
        .from('leads')
        .select('assigned_to')
        .gte('created_at', yesterday);

      const leadsArray = recentLeads ||[];
      
      const staffCounts: Record<string, number> = {};
      leadsArray.forEach((lead: any) => {
        const user = lead.assigned_to;
        staffCounts[user] = (staffCounts[user] || 0) + 1;
      });

      const shuffledStaff = [...staffList].sort(() => 0.5 - Math.random());
      
      for (const staff of shuffledStaff) {
        const count = staffCounts[staff.username] || 0;
        if (count < 30) {
          assignedUser = staff.username;
          assignedName = staff.name || staff.username;
          assignedPhone = staff.phone || "09647160160"; // যদি ডাটাবেসে নাম্বার না থাকে, তাহলে ডিফল্ট নাম্বার
          break;
        }
      }
    }

    const { error } = await supabase.from('leads').insert([{
      name: data.name,
      mobile: data.mobile,
      city: data.city,
      country: data.country,
      trade: data.trade,
      source: data.source,
      status: "Verified",
      assigned_to: assignedUser
    }]);

    if (error) throw error;

    // === FIXED: Return actual data instead of undefined variable ===
    return { 
        success: true, 
        message: "Lead created successfully",
        staffName: assignedName,    
        staffPhone: assignedPhone   
    };

  } catch (error: any) {
    console.error("Lead insertion error:", error);
    return { success: false, message: error.message || "Failed to create lead" };
  }
}