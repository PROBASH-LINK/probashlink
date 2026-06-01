// ফাইল পাথ: src/app/api/cron/daily-red-alert/route.ts

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf'; 

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentLeads, error: leadError } = await supabase
            .from('leads').select('name, mobile, city, assigned_to').gte('created_at', yesterday);

        if (leadError) throw leadError;
        if (!recentLeads || recentLeads.length === 0) return NextResponse.json({ message: "No leads found." });

        const { data: staffList } = await supabase.from('staff_list').select('name, username, phone').eq('on_ad', true);
        if (!staffList || staffList.length === 0) return NextResponse.json({ message: "No active staff found." });

        const groupedLeads: Record<string, any[]> = {};
        recentLeads.forEach(lead => {
            if (lead.assigned_to) {
                if (!groupedLeads[lead.assigned_to]) groupedLeads[lead.assigned_to] = [];
                groupedLeads[lead.assigned_to].push(lead);
            }
        });

        // 🚀 Updated API Credentials
        const instanceId = 'instance165313';
        const token = 'j4wmrhbthtv5m0w5'; 
        let sentCount = 0;

        for (const staffUsername of Object.keys(groupedLeads)) {
            const staffData = staffList.find(s => s.username === staffUsername);
            if (!staffData || !staffData.phone) continue;

            const staffLeads = groupedLeads[staffUsername];
            const doc = new jsPDF({ format: 'a4', unit: 'mm' });

            doc.setFont(undefined, 'bold');
            doc.setFontSize(26);
            doc.setTextColor(24, 52, 150); 
            doc.text("AL ISLAH INT.", 105, 20, { align: "center" });

            doc.setFontSize(12);
            doc.setTextColor(80, 80, 80); 
            doc.text("RL - 1628", 105, 28, { align: "center" });

            doc.setFillColor(245, 245, 245); 
            doc.setDrawColor(220, 220, 220); 
            doc.setLineWidth(0.3);
            doc.roundedRect(45, 33, 120, 10, 2, 2, 'FD'); 

            doc.setFontSize(12);
            doc.setTextColor(30, 30, 30);
            doc.text("Daily Leads Work Update Report", 105, 40, { align: "center" });

            doc.setFont(undefined, 'normal');
            doc.setFontSize(10);
            doc.setTextColor(0, 0, 0);
            
            doc.text(`Staff Name:`, 14, 55);
            doc.setFont(undefined, 'bold');
            doc.text(`${staffData.name || staffUsername}`, 35, 55);
            
            doc.setFont(undefined, 'normal');
            doc.text(`Total Assigned:`, 14, 61);
            doc.setFont(undefined, 'bold');
            doc.setTextColor(220, 38, 38); 
            doc.text(`${staffLeads.length} Leads`, 40, 61);
            
            doc.setFont(undefined, 'normal');
            doc.setTextColor(0, 0, 0);
            const printDate = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' });
            doc.text(`Date: ${printDate}`, 170, 55);
            doc.text(`Time: 24 Hours`, 170, 61);

            let startY = 66; 
            const rowHeight = 11.5; 
            const marginX = 14;
            
            const colSl = 10;
            const colName = 55;
            const colMobile = 35;

            doc.setFillColor(235, 240, 255); 
            doc.setDrawColor(150, 150, 150);
            doc.rect(marginX, startY, 182, 8, 'FD'); 
            
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 0);
            doc.setFont(undefined, 'bold');
            
            doc.text("SL", marginX + 3, startY + 5.5);
            doc.text("Client Name", marginX + colSl + 3, startY + 5.5);
            doc.text("Mobile Number", marginX + colSl + colName + 3, startY + 5.5);
            doc.text("Write Work Update / Comments", marginX + colSl + colName + colMobile + 3, startY + 5.5);

            startY += 8;
            doc.setFont(undefined, 'normal');

            staffLeads.forEach((l, i) => {
                if (startY + rowHeight > 285) { doc.addPage(); startY = 20; }
                
                doc.setDrawColor(150, 150, 150);
                doc.rect(marginX, startY, 182, rowHeight); 
                doc.line(marginX + colSl, startY, marginX + colSl, startY + rowHeight);
                doc.line(marginX + colSl + colName, startY, marginX + colSl + colName, startY + rowHeight);
                doc.line(marginX + colSl + colName + colMobile, startY, marginX + colSl + colName + colMobile, startY + rowHeight);

                doc.setFontSize(9);
                doc.setTextColor(30, 30, 30);
                doc.text(String(i + 1), marginX + 3, startY + 6.5);
                
                let rawName = l.name || "Unknown";
                if (rawName.length > 25) rawName = rawName.substring(0, 23) + ".."; 
                
                doc.setFont(undefined, 'bold');
                doc.text(rawName.toUpperCase(), marginX + colSl + 2, startY + 6.5); 
                
                doc.setTextColor(24, 52, 150); 
                doc.text(l.mobile || "-", marginX + colSl + colName + 3, startY + 6.5);
                
                startY += rowHeight;
            });

            const pdfArrayBuffer = doc.output('arraybuffer');
            const pdfBase64 = Buffer.from(pdfArrayBuffer).toString('base64');

            const msg = `🚨 *RED ALERT - কঠোর নির্দেশনা* 🚨\n\nস্টাফ: *${staffData.name || staffUsername}*\n\nবিগত ২৪ ঘণ্টায় আপনাকে *${staffLeads.length} টি* নতুন লিড দেওয়া হয়েছে। এই মেসেজের সাথে দেওয়া PDF ফাইলটি প্রিন্ট করে লিডগুলোর সর্বশেষ কাজের আপডেট লিখে অবিলম্বে জেনারেল ম্যানেজার (GM) মহোদয়ের কাছে রিপোর্ট করার জন্য কঠোরভাবে নির্দেশ দেওয়া হচ্ছে।\n\n⚠️ *সতর্কতা:* কাজে কোনো ধরণের অবহেলা বা বিলম্ব কোনোভাবেই গ্রহণযোগ্য নয়! আজকের মধ্যেই রিপোর্ট জমা নিশ্চিত করুন।\n\n- *ম্যানেজমেন্ট*\n🏢 AL ISLAH INT. RL-1628`;

            let phone = staffData.phone.replace(/\D/g, '');
            if (phone.length === 11 && phone.startsWith('01')) phone = '88' + phone;

            const payload = {
                token: token, to: `+${phone}`, document: pdfBase64, filename: `Daily_Leads_Report_${staffUsername}.pdf`, caption: msg
            };

            try {
                await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
                });
                sentCount++;
            } catch (err) { console.error("WA Send Error:", err); }

            await new Promise(resolve => setTimeout(resolve, 800)); 
        }

        return NextResponse.json({ success: true, message: `Red alerts sent automatically to ${sentCount} staff members.` });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}