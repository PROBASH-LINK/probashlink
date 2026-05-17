// ফাইল পাথ: src/app/management/dashboard/passports/workflow/workflowUtils.ts
import { supabase } from "@/lib/supabase";

const INSTANCE_ID = "instance165313";
const TOKEN = "j4wmrhbthtv5m0w5";

// 🚀 ১. স্টাফের ফোন নাম্বার বের করার ফাংশন
export const getStaffPhone = async (staffName: string) => {
    if (!staffName) return "";
    const { data } = await supabase.from('staff_list').select('phone').or(`name.eq."${staffName}",username.eq."${staffName}"`).maybeSingle();
    if (data && data.phone) {
        let p = data.phone.replace(/\D/g, "");
        return p.length === 11 && p.startsWith("01") ? "88" + p : p;
    }
    return "";
};

// 🚀 ২. PDF ফাইল Supabase এ আপলোড করার ফাংশন
export const uploadPdfToTickets = async (file: File, prefix: string, passportNo: string) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${prefix}_${passportNo}_${Date.now()}.${fileExt}`;
    
    const { error } = await supabase.storage.from('tickets').upload(fileName, file);
    if (error) throw new Error(`Failed to upload ${prefix} file.`);
    
    const { data } = supabase.storage.from('tickets').getPublicUrl(fileName);
    return data.publicUrl;
};

// 🚀 ৩. WhatsApp এ PDF ডকুমেন্ট পাঠানোর ফাংশন
export const sendWaDocument = async (phone: string, pdfUrl: string, filename: string, caption: string) => {
    await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/document`, {
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: TOKEN, to: phone, document: pdfUrl, filename, caption })
    });
};

// 🚀 ৪. WhatsApp এ ছবি পাঠানোর ফাংশন
export const sendWaImage = async (phone: string, imageUrl: string, caption: string) => {
    await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/image`, {
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: TOKEN, to: "+" + phone, image: imageUrl, caption })
    });
};

// 🚀 ৫. WhatsApp এ শুধু টেক্সট মেসেজ পাঠানোর ফাংশন
export const sendWaText = async (phone: string, text: string) => {
    await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/chat`, {
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: TOKEN, to: "+" + phone, body: text })
    });
};