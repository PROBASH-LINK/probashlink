import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

// 5 PM Cron API
export async function GET() {
    try {
        const yesterday = new Date();
        yesterday.setHours(yesterday.getHours() - 24);

        const { data: recentLeads } = await supabase
            .from('leads')
            .select('*')
            .gte('created_at', yesterday.toISOString());

        if (!recentLeads || recentLeads.length === 0) {
            return NextResponse.json({ message: "No new leads in last 24 hours" });
        }

        const leadsByStaff: Record<string, any[]> = {};
        recentLeads.forEach((lead: any) => {
            if (!leadsByStaff[lead.assigned_to]) leadsByStaff[lead.assigned_to] = [];
            leadsByStaff[lead.assigned_to].push(lead);
        });

        const { data: staffs } = await supabase.from('staff_list').select('name, username, phone');
        let sentCount = 0;

        for (const staffUsername of Object.keys(leadsByStaff)) {
            const staffLeads = leadsByStaff[staffUsername];
            const staffData = staffs?.find(s => s.username === staffUsername);
            
            if (!staffData || !staffData.phone) continue;

            let cleanPhone = staffData.phone.replace(/\D/g, '');
            if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

            const doc = new jsPDF('p', 'mm', 'a4');
            doc.setFontSize(14);
            doc.text(`Daily Leads Report (5 PM) - ${staffData.name}`, 105, 15, { align: "center" });
            doc.setFontSize(10);
            doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 22, { align: "center" });

            const tableRows = staffLeads.map((lead: any, index: number) => [
                index + 1,
                lead.name,
                lead.mobile,
                lead.country || "N/A",
                "" 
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
            const messageBody = `বিগত ২৪ ঘণ্টার নতুন লিডগুলো দেওয়া হলো। PDF প্রিন্ট করে পুনরায় কথা বলে কমেন্ট বক্সে আপডেট লিখে জেনারেল ম্যানেজার এর সিংনেচার নিবেন।`;

            const params = new URLSearchParams();
            params.append('token', 'u5vg1nipbiuzwz34');
            params.append('to', "+" + cleanPhone);
            params.append('document', pdfBase64);
            params.append('filename', `5PM_New_Leads_${staffUsername}.pdf`);
            params.append('caption', messageBody);

            await fetch(`https://api.ultramsg.com/instance165608/messages/document`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params.toString()
            });
            sentCount++;
        }

        return NextResponse.json({ success: true, message: `Sent 5 PM reports to ${sentCount} staffs.` });
    } catch (error) {
        return NextResponse.json({ success: false, error: "Internal Error" }, { status: 500 });
    }
}