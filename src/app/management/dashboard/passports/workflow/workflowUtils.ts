import {uploadLegacyDocument} from '@/lib/documents/legacy-client';
import {isPdfDocument} from '@/lib/documents/scan-preview';
import { sendOfficialNotification } from '@/lib/operations/notification-client';
// ফাইল পাথ: src/app/management/dashboard/passports/workflow/workflowUtils.ts
import toast from "react-hot-toast";
import { supabase } from "@/lib/supabase";



// 🚀 ১. স্টাফের ফোন নাম্বার বের করার ফাংশন
export const getStaffPhone = async (staffName: string) => {
    if (!staffName) return "";
    const { data } = await supabase.from('staff_list').select('phone').or(`name.eq."${staffName}",username.eq."${staffName}"`).maybeSingle();
    if (data && data.phone) {
        const p = data.phone.replace(/\D/g, "");
        return p.length === 11 && p.startsWith("01") ? "88" + p : p;
    }
    return "";
};

// 🚀 ২. PDF ফাইল Supabase এ আপলোড করার ফাংশন
export const uploadPdfToTickets = async (file: File, purpose: string, passportId: string | number) => {
    return uploadLegacyDocument(file, {bucket:'tickets', recordType:'passport', recordId:passportId, purpose});
};

// 🚀 ৩. WhatsApp এ PDF ডকুমেন্ট পাঠানোর ফাংশন
export const sendWaDocument = async (phone: string, pdfUrl: string, filename: string, caption: string) => {
    await sendOfficialNotification({phone, document:pdfUrl, filename, message:caption}).catch(()=>toast.error("তথ্য সংরক্ষিত; WhatsApp notification queue-তে যোগ হয়নি।"));
};

// 🚀 ৪. WhatsApp এ ছবি পাঠানোর ফাংশন
export const sendWaImage = async (phone: string, imageUrl: string, caption: string) => {
    const media=isPdfDocument(imageUrl)?{document:imageUrl,filename:'Passport.pdf'}:{image:imageUrl};
    await sendOfficialNotification({phone, ...media, message:caption}).catch(()=>toast.error("তথ্য সংরক্ষিত; WhatsApp notification queue-তে যোগ হয়নি।"));
};

// 🚀 ৫. WhatsApp এ শুধু টেক্সট মেসেজ পাঠানোর ফাংশন
export const sendWaText = async (phone: string, text: string) => {
    await sendOfficialNotification({phone, message:text}).catch(()=>toast.error("তথ্য সংরক্ষিত; WhatsApp notification queue-তে যোগ হয়নি।"));
};
