// ফাইল পাথ: src/app/api/cron/send-10am-report/route.ts

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

// 10 AM Cron API (72 Hours Old Random Leads)
export async function GET() {
    try {
        // ৭২ ঘণ্টা (3 দিন) আগের সময় বের করা
        const targetTime = new Date();
        targetTime.setHours(targetTime.getHours() - 72);

        const { data: staffs } = await supabase.from('staff_list').select('name, username, phone');
        if (!staffs) return NextResponse.json({ message: "No staffs found" });

        let sentCount = 0;

        for (const staff of staffs) {
            if (!staff.phone) continue;

            // ঐ স্টাফের ৭২ ঘণ্টার আগের "সব" লিড নিয়ে আসা
            const { data: allOldLeads } = await supabase
                .from('leads')
                .select('*')
                .eq('assigned_to', staff.username)
                .lt('created_at', targetTime.toISOString());

            // যদি ৭২ ঘণ্টার আগের কোনো লিড না থাকে, তবে স্কিপ করবে
            if (!allOldLeads || allOldLeads.length === 0) continue;

            // 🚀 র‍্যান্ডমলি (এলোমেলোভাবে) ১০টি লিড বেছে নেওয়া
            const shuffledLeads = allOldLeads.sort(() => 0.5 - Math.random());
            const random10Leads = shuffledLeads.slice(0, 10);

            let cleanPhone = staff.phone.replace(/\D/g, '');
            if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

            // 📄 PDF Create
            const doc = new jsPDF('p', 'mm', 'a4');
            doc.setFontSize(14);
            // PDF এর হেডারে আপডেট করা হলো
            doc.text(`72 Hours Old Follow-up Leads - ${staff.name}`, 105, 15, { align: "center" });
            doc.setFontSize(10);
            doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 22, { align: "center" });

            const tableRows = random10Leads.map((lead: any, index: number) => [
                index + 1,
                lead.name,
                lead.mobile,
                lead.country || "N/A",
                "" // ফাকা কমেন্ট বক্স
            ]);

            (doc as any).autoTable({
                head: [["SL", "Name", "Number", "Country", "Comments (Manager Approval)"]],
                body: tableRows,
                startY: 30,
                theme: 'grid',
                styles: { minCellHeight: 20, valign: 'middle', fontSize: 9 }, 
                columnStyles: { 4: { cellWidth: 70 } } 
            });

            const pdfBase64 = doc.output('datauristring');
            
            // 🚀 আপনার বলা নির্দিষ্ট মেসেজ
            const messageBody = `শুভ সকাল! এগুলো ৭২ ঘণ্টা আগের লিড, তাদের সাথে আবার যোগাযোগ করার জন্য বিশেষ ভাবে বলা হল। PDF প্রিন্ট করে কথা বলে কমেন্ট বক্সে আপডেট লিখে জেনারেল ম্যানেজার এর সিংনেচার নিবেন।`;

            const params = new URLSearchParams();
            params.append('token', 'u5vg1nipbiuzwz34');
            params.append('to', "+" + cleanPhone);
            params.append('document', pdfBase64);
            params.append('filename', `72H_Old_Leads_${staff.username}.pdf`);
            params.append('caption', messageBody);

            await fetch(`https://api.ultramsg.com/instance165608/messages/document`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params.toString()
            });
            sentCount++;
        }

        return NextResponse.json({ success: true, message: `Sent 10 AM reports to ${sentCount} staffs.` });
    } catch (error) {
        return NextResponse.json({ success: false, error: "Internal Error" }, { status: 500 });
    }
}