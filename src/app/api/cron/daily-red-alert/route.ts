// ফাইল পাথ: src/app/api/cron/daily-red-alert/route.ts

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf'; // 🚀 Server-safe PDF Generator

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ১. গত ২৪ ঘণ্টার লিড বের করা
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentLeads } = await supabase
            .from('leads')
            .select('name, mobile, city, assigned_to')
            .gte('created_at', yesterday);

        if (!recentLeads || recentLeads.length === 0) {
            return NextResponse.json({ message: "No leads found in the last 24 hours." });
        }

        // ২. স্টাফ লিস্ট নিয়ে আসা
        const { data: staffList } = await supabase.from('staff_list').select('name, username, phone').eq('on_ad', true);
        if (!staffList) return NextResponse.json({ message: "No active staff found." });

        // ৩. স্টাফ অনুযায়ী লিড ভাগ (Group) করা
        const groupedLeads: Record<string, any[]> = {};
        recentLeads.forEach(lead => {
            if (!groupedLeads[lead.assigned_to]) groupedLeads[lead.assigned_to] = [];
            groupedLeads[lead.assigned_to].push(lead);
        });

        const instanceId = 'instance165608';
        const token = 'u5vg1nipbiuzwz34'; 
        let sentCount = 0;

        // ৪. প্রত্যেক স্টাফের জন্য আলাদা PDF তৈরি এবং মেসেজ সেন্ড
        for (const staffUsername of Object.keys(groupedLeads)) {
            const staffData = staffList.find(s => s.username === staffUsername);
            if (!staffData || !staffData.phone) continue;

            const staffLeads = groupedLeads[staffUsername];

            // 📄 PDF তৈরি (Server-side compatible)
            const doc = new jsPDF();
            
            // Header
            doc.setFontSize(18);
            doc.setTextColor(220, 38, 38);
            doc.text("AL ISLAH INT. RL-1628", 105, 15, { align: "center" });

            doc.setFontSize(14);
            doc.setTextColor(0, 0, 0);
            doc.text(`Daily Leads Work Update Report`, 105, 23, { align: "center" });

            doc.setFontSize(10);
            doc.text(`Staff Name: ${staffData.name || staffUsername}`, 14, 35);
            doc.text(`Total Assigned (Last 24h): ${staffLeads.length}`, 14, 41);
            
            // Bangladesh Date
            const printDate = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' });
            doc.text(`Report Date: ${printDate}`, 14, 47);

            // 🚀 Table Drawing (Without relying on browser DOM)
            let startY = 55;
            
            // Table Header Background
            doc.setFillColor(30, 58, 138); 
            doc.rect(14, startY, 182, 10, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFont(undefined, 'bold');
            doc.text("SL", 16, startY + 7);
            doc.text("Client Name", 28, startY + 7);
            doc.text("Mobile Number", 90, startY + 7);
            doc.text("Write Work Update / Comments", 130, startY + 7);

            startY += 10;
            doc.setTextColor(0, 0, 0);
            doc.setFont(undefined, 'normal');

            // Table Rows
            staffLeads.forEach((l, i) => {
                // Add new page if reached bottom
                if (startY > 260) {
                    doc.addPage();
                    startY = 20;
                }
                
                doc.setDrawColor(200, 200, 200);
                doc.rect(14, startY, 182, 28); // 🚀 Row height 28 for writing comments
                
                // Column Lines
                doc.line(26, startY, 26, startY + 28);
                doc.line(88, startY, 88, startY + 28);
                doc.line(128, startY, 128, startY + 28);

                // Row Data
                doc.text(String(i + 1), 16, startY + 14);
                
                const splitName = doc.splitTextToSize(l.name || "Unknown", 58);
                doc.text(splitName, 28, startY + 14);
                doc.text(l.mobile || "-", 90, startY + 14);
                // Comment box is the empty space from 128 to end
                
                startY += 28;
            });

            // Convert PDF to Base64
            const pdfBase64 = doc.output('datauristring');

            // ✉️ WhatsApp Message
            const msg = `🚨 *RED ALERT - কঠোর নির্দেশনা* 🚨\n\nস্টাফ: *${staffData.name || staffUsername}*\n\nবিগত ২৪ ঘণ্টায় আপনাকে *${staffLeads.length} টি* নতুন লিড দেওয়া হয়েছে। এই মেসেজের সাথে দেওয়া PDF ফাইলের লিডগুলোর সর্বশেষ কাজের আপডেট লিখে অবিলম্বে জেনারেল ম্যানেজার (GM) মহোদয়ের কাছে রিপোর্ট করার জন্য কঠোরভাবে নির্দেশ দেওয়া হচ্ছে。\n\n⚠️ *সতর্কতা:* কাজে কোনো ধরণের অবহেলা বা বিলম্ব কোনোভাবেই গ্রহণযোগ্য নয়! আজকের মধ্যেই রিপোর্ট জমা নিশ্চিত করুন।\n\n- *ম্যানেজমেন্ট*\n🏢 AL ISLAH INT. RL-1628`;

            let phone = staffData.phone.replace(/\D/g, '');
            if (phone.length === 11 && phone.startsWith('01')) phone = '88' + phone;

            // UltraMsg API Call
            const params = new URLSearchParams();
            params.append('token', token); 
            params.append('to', `+${phone}`);
            params.append('document', pdfBase64);
            params.append('filename', `Daily_Leads_Report_${staffUsername}.pdf`);
            params.append('caption', msg);

            try {
                await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: params.toString()
                });
                sentCount++;
            } catch (err) {
                console.error("WA Send Error:", err);
            }

            // WhatsApp block bypass delay (600ms)
            await new Promise(resolve => setTimeout(resolve, 600)); 
        }

        return NextResponse.json({ 
            success: true, 
            message: `Red alerts with PDFs sent automatically to ${sentCount} staff members.` 
        });

    } catch (error: any) {
        console.error("Daily Red Alert Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}