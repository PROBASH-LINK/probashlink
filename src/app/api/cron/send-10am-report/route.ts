import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const authHeader = request.headers.get('authorization');
        if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
            return new NextResponse('Unauthorized', { status: 401 });
        }

        const targetTime = new Date();
        targetTime.setHours(targetTime.getHours() - 72);

        const { data: staffs } = await supabase.from('staff_list').select('name, username, phone');
        if (!staffs) return NextResponse.json({ message: "No staffs found" });

        let sentCount = 0;

        for (const staff of staffs) {
            if (!staff.phone) continue;

            const { data: allOldLeads } = await supabase
                .from('leads')
                .select('*')
                .eq('assigned_to', staff.username)
                .lt('created_at', targetTime.toISOString());

            if (!allOldLeads || allOldLeads.length === 0) continue;

            const shuffledLeads = allOldLeads.sort(() => 0.5 - Math.random());
            const random10Leads = shuffledLeads.slice(0, 10);

            let cleanPhone = staff.phone.replace(/\D/g, '');
            if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;
            const targetPhone = "+" + cleanPhone;

            const doc = new jsPDF('p', 'mm', 'a4');
            doc.setFontSize(14);
            doc.text(`72 Hours Old Follow-up Leads - ${staff.name}`, 105, 15, { align: "center" });
            doc.setFontSize(10);
            doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 22, { align: "center" });

            const tableRows = random10Leads.map((lead: any, index: number) => [
                index + 1, lead.name, lead.mobile, lead.country || "N/A", "" 
            ]);

            (doc as any).autoTable({
                head: [["SL", "Name", "Number", "Country", "Comments (Manager Approval)"]],
                body: tableRows,
                startY: 30,
                theme: 'grid',
                styles: { minCellHeight: 20, valign: 'middle', fontSize: 9 }, 
                columnStyles: { 4: { cellWidth: 70 } } 
            });

            // 🚀 Base64 জেনারেট
            const pdfBase64 = doc.output('datauristring');
            const messageBody = `শুভ সকাল! এগুলো ৭২ ঘণ্টা আগের লিড, তাদের সাথে আবার যোগাযোগ করার জন্য বিশেষ ভাবে বলা হল। PDF প্রিন্ট করে কথা বলে কমেন্ট বক্সে আপডেট লিখে জেনারেল ম্যানেজার এর সিংনেচার নিবেন।`;

            // 🚀 JSON পেলোড
            const payload = {
                token: 'u5vg1nipbiuzwz34',
                to: targetPhone,
                document: pdfBase64,
                filename: `72H_Old_Leads_${staff.username}.pdf`,
                caption: messageBody
            };

            try {
                const res = await fetch(`https://api.ultramsg.com/instance165608/messages/document`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                
                const data = await res.json();
                console.log(`10AM API Response for ${staff.username}:`, data);
                sentCount++;
            } catch (err) {
                console.error(`Failed to send 10AM report to ${staff.username}:`, err);
            }
        }

        return NextResponse.json({ success: true, message: `Sent 10 AM PDF reports to ${sentCount} staffs.` });
    } catch (error) {
        console.error("10 AM Cron Error:", error);
        return NextResponse.json({ success: false, error: "Internal Error" }, { status: 500 });
    }
}