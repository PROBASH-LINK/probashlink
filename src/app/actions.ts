"use server";

import { createClient } from "@supabase/supabase-js";

// Supabase Client Initialization
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// UltraMsg Credentials
const ULTRAMSG_INSTANCE_ID = "instance165608";
const ULTRAMSG_TOKEN = "u5vg1nipbiuzwz34";

// =========================================================================
// ১. SMS Sending Function (OTP)
// =========================================================================
export async function sendSmsOTP(mobile: string, code: string) {
  const apiKey = "HQhy3vfn2LSgTHE8RSSw";
  const senderId = "8809648904790";
  const message = `Your Website OTP is ${code}`;

  let formattedNumber = mobile.replace(/\D/g, "");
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

      if (jsonResponse.response_code === 202 || (jsonResponse.success_message && !jsonResponse.error_message)) {
        return { success: true };
      }

      if (jsonResponse.error_message) {
        return { success: false, message: `Gateway Error: ${jsonResponse.error_message}` };
      }
    } catch {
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

// =========================================================================
// ২. /apply পেজের হুবহু লজিক অনুযায়ী Lead Creation & Smart Staff Assignment
// =========================================================================
export async function createLeadWithStaffAssignment(data: {
  name: string;
  mobile: string;
  city?: string;
  country?: string;
  trade?: string;
  source?: string;
  notes?: string;
}) {
  try {
    const cleanMobile = data.mobile.replace(/\D/g, "");
    const targetCountry = data.country || "Saudi Arabia";
    const trade = data.trade || "Visa Application";
    const leadSource = data.source || "web";

    // 🕐 ১. বাংলাদেশ সময় অনুযায়ী আজকের শুরু (00:00:00 BDT) বের করা
    const dhakaDateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
    const utcStartIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

    // 📊 ২. আজকের দিনে আসাইন হওয়া সমস্ত লিড আনা (কাউন্টিং ও রাউন্ড-রবিনের জন্য)
    const { data: todayLeads } = await supabase
      .from("leads")
      .select("id, assigned_to, status, created_at")
      .gte("created_at", utcStartIso)
      .order("created_at", { ascending: true });

    // 👥 ৩. শুধুমাত্র যাদের on_ad === true রয়েছে এমন সক্রিয় স্টাফদের আনা
    const { data: allStaffs, error: staffError } = await supabase
      .from("staff_list")
      .select("id, name, username, phone, on_ad, admin, last_active_at")
      .eq("on_ad", true)
      .order("id", { ascending: true });

    let regularStaffs = allStaffs || [];
    if (regularStaffs.length === 0) {
      const { data: fallbackStaffs } = await supabase
        .from("staff_list")
        .select("id, name, username, phone, on_ad, admin, last_active_at")
        .limit(5);
      regularStaffs = fallbackStaffs || [];
    }

    if (regularStaffs.length === 0) {
      throw new Error("বর্তমানে কোনো সক্রিয় স্টাফ পাওয়া যায়নি।");
    }

    const nowTime = Date.now();

    // ⚙️ ৪. /apply পেজের অ্যান্টি-হোর্ডিং ও অ্যাক্টিভিটি মূল্যায়ন
    const evaluatedStaffs = regularStaffs.map((staff) => {
      const uLower = (staff.username || "").toLowerCase();
      const nLower = (staff.name || "").toLowerCase();

      const myLeads = (todayLeads || []).filter((l) => {
        const aLower = (l.assigned_to || "").toLowerCase();
        return aLower === uLower || aLower === nLower;
      });

      const uncalledLeads = myLeads.filter((l) => l.status === "New");
      const uncalledCount = uncalledLeads.length;

      // 🚀 আপডেট: ডেইলি ১৫০ লিডের ক্যাপ (৫০ থেকে ১৫০ করা হয়েছে)
      const isCapExceeded = myLeads.length >= 150;

      // ৬০ মিনিটের বেশি ইনঅ্যাক্টিভ থাকলে বাদ
      let isInactive = false;
      if (staff.last_active_at) {
        const minsSinceActive = (nowTime - new Date(staff.last_active_at).getTime()) / (1000 * 60);
        if (minsSinceActive > 60) isInactive = true;
      }

      // ৫টি আনকল্ড লিড জমে থাকলে ব্লক (বা ৪টি আনকল্ড শেষ ৬০ মিনিটের মধ্যে জমে থাকা)
      let isBlocked = uncalledCount >= 5;
      if (!isBlocked && uncalledCount >= 4 && myLeads.length >= 4) {
        const sortedUncalled = uncalledLeads.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        if (sortedUncalled.length > 0) {
          const minsSinceRecent = (nowTime - new Date(sortedUncalled[0].created_at).getTime()) / (1000 * 60);
          if (minsSinceRecent < 60) {
            isBlocked = true;
          }
        }
      }

      return {
        ...staff,
        uncalledCount,
        myLeadsCount: myLeads.length,
        isEligible: !isCapExceeded && !isInactive && !isBlocked,
        isBlocked,
      };
    });

    // 🎯 ৫. ফিল্টার ও ফলব্যাক টায়ার
    let eligibleStaffs = evaluatedStaffs.filter((s) => s.isEligible);
    if (eligibleStaffs.length === 0) eligibleStaffs = evaluatedStaffs.filter((s) => !s.isBlocked);
    if (eligibleStaffs.length === 0) eligibleStaffs = evaluatedStaffs;

    // 🏆 ৬. যার সবচেয়ে কম আনকল্ড লিড আছে তাদের প্রাইম পুল
    const minUncalled = Math.min(...eligibleStaffs.map((s) => s.uncalledCount));
    const primePool = eligibleStaffs.filter((s) => s.uncalledCount === minUncalled);

    // 🔄 ৭. ফেয়ার রাউন্ড-রবিন নির্বাচন
    const lastAssignedUsername =
      todayLeads && todayLeads.length > 0
        ? (todayLeads[todayLeads.length - 1].assigned_to || "").toLowerCase()
        : "";

    const lastIndexInPool = primePool.findIndex(
      (s) => (s.username || "").toLowerCase() === lastAssignedUsername
    );

    let assignedStaff: any;
    if (lastIndexInPool !== -1 && lastIndexInPool < primePool.length - 1) {
      assignedStaff = primePool[lastIndexInPool + 1];
    } else {
      assignedStaff = primePool[0];
    }

    const assignedUsername = assignedStaff.username || "admin";
    const assignedPhone = assignedStaff.phone || "01964716016";
    const assignedName = assignedStaff.name || "Executive";
    const staffWorkspace =
      assignedStaff.admin && assignedStaff.admin !== "ALL" ? assignedStaff.admin : "AL ISLAH INT";

    // 📝 ৮. লিড ইনসার্ট করা (created_at বর্তমান সময় এবং status "New")
    const { data: newLead, error: insertError } = await supabase
      .from("leads")
      .insert([
        {
          name: data.name,
          mobile: cleanMobile,
          city: data.city || "Not Provided",
          country: targetCountry,
          target_country: targetCountry,
          admin: staffWorkspace,
          trade: trade,
          source: leadSource,
          status: "New",
          assigned_to: assignedUsername,
          notes: data.notes || null,
          created_at: new Date().toISOString(),
        },
      ])
      .select()
      .single();

    if (insertError) throw insertError;

    // 🔢 ৯. আজকের স্টাফের ক্রমিক নম্বর বের করা (01, 02, 03...)
    const { count: dailyLeadCount } = await supabase
      .from("leads")
      .select("id", { count: "exact" })
      .eq("assigned_to", assignedUsername)
      .gte("created_at", utcStartIso);

    const currentLeadNumber = (dailyLeadCount || 1).toString().padStart(2, "0");

    // 📲 ১০. স্টাফের WhatsApp-এ ম্যাজিক লিংক সহ নোটিফিকেশন পাঠানো
    if (assignedPhone) {
      let staffPhoneForApi = assignedPhone.replace(/\D/g, "");
      if (staffPhoneForApi.startsWith("01")) staffPhoneForApi = "88" + staffPhoneForApi;

      const maskedMobile =
        cleanMobile.length === 11
          ? cleanMobile.slice(0, 5) + "***" + cleanMobile.slice(-3)
          : cleanMobile;

      const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${newLead.id}&u=${assignedUsername}&key=alislah_auth_1628`;

      let sourceTitle = "আজকের নতুন লিড";
      if (leadSource === "recycled_lead") sourceTitle = "♻️ রিবুট/রিসাইকেল্ড লিড";
      else if (leadSource === "remote_apply") sourceTitle = "💻 রিমোট পোর্টাল লিড";
      else if (leadSource === "web") sourceTitle = "🌐 অর্গানিক ওয়েব লিড";

      const staffMessage = `🎯 *${sourceTitle} (নং: ${currentLeadNumber})*\n\n👤 *ক্লায়েন্টের নাম:* ${data.name}\n📱 *মোবাইল নম্বর:* ${maskedMobile}\n🌍 *গন্তব্য দেশ:* ${targetCountry}\n🏢 *অফিস:* ${staffWorkspace}\n\n🔗 *সরাসরি কল করতে ও স্ট্যাটাস আপডেট দিতে ক্লিক করুন:*\n${magicLink}`;

      const waStaffParams = new URLSearchParams();
      waStaffParams.append("token", ULTRAMSG_TOKEN);
      waStaffParams.append("to", `${staffPhoneForApi}@c.us`);
      waStaffParams.append("body", staffMessage);

      fetch(`https://api.ultramsg.com/${ULTRAMSG_INSTANCE_ID}/messages/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: waStaffParams.toString(),
      }).catch((err) => console.error("Staff WA Alert Error:", err));
    }

    return {
      success: true,
      message: "Lead created and distributed successfully",
      staffName: assignedName,
      staffPhone: assignedPhone,
      assignedUser: assignedUsername,
      leadId: newLead.id,
      lead: newLead,
    };
  } catch (error: any) {
    console.error("Lead distribution error:", error);
    return { success: false, message: error.message || "Failed to create lead" };
  }
}