// ফাইল পাথ: src/app/api/cron/daily-red-alert/route.ts

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf'; 

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // ১. গত ২৪ ঘণ্টার লিড বের করা
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentLeads, error: leadError } = await supabase
            .from('leads')
            .select('name, mobile, city, assigned_to')
            .gte('created_at', yesterday);

        if (leadError) throw leadError;

        if (!recentLeads || recentLeads.length === 0) {
            return NextResponse.json({ message: "No leads found in the last 24 hours." });
        }

        // ২. মেইন স্টাফ লিস্ট নিয়ে আসা
        const { data: staffList } = await supabase.from('staff_list').select('name, username, phone').eq('on_ad', true);
        if (!staffList || staffList.length === 0) {
            return NextResponse.json({ message: "No active staff found." });
        }

        // ৩. স্টাফ অনুযায়ী লিড ভাগ (Group) করা
        const groupedLeads: Record<string, any[]> = {};
        recentLeads.forEach(lead => {
            if (lead.assigned_to) {
                if (!groupedLeads[lead.assigned_to]) groupedLeads[lead.assigned_to] = [];
                groupedLeads[lead.assigned_to].push(lead);
            }
        });

        const instanceId = 'instance165608';
        const token = 'u5vg1nipbiuzwz34'; 
        let sentCount = 0;

        // ৪. প্রত্যেক স্টাফের জন্য আলাদা PDF তৈরি এবং মেসেজ সেন্ড
        for (const staffUsername of Object.keys(groupedLeads)) {
            const staffData = staffList.find(s => s.username === staffUsername);
            if (!staffData || !staffData.phone) continue;

            const staffLeads = groupedLeads[staffUsername];

            // 📄 A4 সাইজের PDF তৈরি 
            const doc = new jsPDF({ format: 'a4', unit: 'mm' });

            // ================= HEADER DESIGN =================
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

            // ================= INFO SECTION =================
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

            // ================= TABLE DESIGN =================
            let startY = 66; 
            const rowHeight = 11.5; 
            const marginX = 14;
            
            const colSl = 10;
            const colName = 55;
            const colMobile = 35;

            doc.setFillColor(235, 240, 255); 
            doc.setDrawColor(150, 150, 150);
            doc.setLineWidth(0.2);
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
                if (startY + rowHeight > 285) {
                    doc.addPage();
                    startY = 20; 
                }
                
                doc.setDrawColor(150, 150, 150);
                doc.rect(marginX, startY, 182, rowHeight); 
                
                doc.line(marginX + colSl, startY, marginX + colSl, startY + rowHeight);
                doc.line(marginX + colSl + colName, startY, marginX + colSl + colName, startY + rowHeight);
                doc.line(marginX + colSl + colName + colMobile, startY, marginX + colSl + colName + colMobile, startY + rowHeight);

                doc.setFontSize(9);
                doc.setTextColor(30, 30, 30);
                
                doc.text(String(i + 1), marginX + 3, startY + 6.5);
                
                let rawName = l.name || "Unknown";
                if (rawName.length > 25) {
                    rawName = rawName.substring(0, 23) + ".."; 
                }
                doc.setFont(undefined, 'bold');
                doc.text(rawName.toUpperCase(), marginX + colSl + 2, startY + 6.5); 
                
                doc.setFont(undefined, 'bold');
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
                token: token,
                to: `+${phone}`,
                document: pdfBase64,
                filename: `Daily_Leads_Report_${staffUsername}.pdf`,
                caption: msg
            };

            try {
                await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                sentCount++;
            } catch (err) {
                console.error("WA Send Error:", err);
            }

            await new Promise(resolve => setTimeout(resolve, 800)); 
        }

        // ==========================================
        // 🚀 5. Generate and Send GM (General Manager) Summary Report
        // ==========================================
        const { data: gmStaff } = await supabase.from('staff_list').select('name, phone').eq('username', 'lemon56').maybeSingle();
        
        if (gmStaff && gmStaff.phone) {
            // Summary Data Prepare & Sort (Highest leads first)
            const summaryData = Object.keys(groupedLeads).map(username => {
                const staff = staffList.find(s => s.username === username);
                return {
                    name: staff ? staff.name : username,
                    count: groupedLeads[username].length
                };
            }).sort((a, b) => b.count - a.count);

            if (summaryData.length > 0) {
                // 📄 GM PDF Generation
                const gmDoc = new jsPDF({ format: 'a4', unit: 'mm' });

                gmDoc.setFont(undefined, 'bold');
                gmDoc.setFontSize(26);
                gmDoc.setTextColor(24, 52, 150);
                gmDoc.text("AL ISLAH INT.", 105, 20, { align: "center" });

                gmDoc.setFontSize(12);
                gmDoc.setTextColor(80, 80, 80);
                gmDoc.text("RL - 1628", 105, 28, { align: "center" });

                gmDoc.setFillColor(245, 245, 245);
                gmDoc.setDrawColor(220, 220, 220);
                gmDoc.setLineWidth(0.3);
                gmDoc.roundedRect(45, 33, 120, 10, 2, 2, 'FD');

                gmDoc.setFontSize(12);
                gmDoc.setTextColor(30, 30, 30);
                gmDoc.text("Daily Leads Distribution Summary", 105, 40, { align: "center" });

                const printDateGm = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' });
                gmDoc.setFont(undefined, 'normal');
                gmDoc.setFontSize(10);
                gmDoc.text(`Report To: General Manager`, 14, 55);
                gmDoc.text(`Date: ${printDateGm}`, 170, 55);

                // GM Table Header
                let gy = 66;
                gmDoc.setFillColor(235, 240, 255);
                gmDoc.setDrawColor(150, 150, 150);
                gmDoc.rect(14, gy, 182, 8, 'FD');

                gmDoc.setFontSize(10);
                gmDoc.setTextColor(0, 0, 0);
                gmDoc.setFont(undefined, 'bold');
                gmDoc.text("SL", 17, gy + 5.5);
                gmDoc.text("Staff Name", 40, gy + 5.5);
                gmDoc.text("Total Leads Assigned", 130, gy + 5.5);

                gy += 8;
                gmDoc.setFont(undefined, 'normal');

                let totalLeadsAssigned = 0;

                // GM Table Rows
                summaryData.forEach((sd, index) => {
                    if (gy > 280) {
                        gmDoc.addPage();
                        gy = 20;
                    }
                    totalLeadsAssigned += sd.count;

                    gmDoc.setDrawColor(150, 150, 150);
                    gmDoc.rect(14, gy, 182, 10);
                    gmDoc.line(35, gy, 35, gy + 10);
                    gmDoc.line(125, gy, 125, gy + 10);

                    gmDoc.text(String(index + 1), 17, gy + 6.5);
                    gmDoc.setFont(undefined, 'bold');
                    gmDoc.text(sd.name.toUpperCase(), 40, gy + 6.5);
                    
                    gmDoc.setTextColor(220, 38, 38);
                    gmDoc.text(`${sd.count} Leads`, 130, gy + 6.5);
                    
                    gmDoc.setTextColor(0, 0, 0);
                    gmDoc.setFont(undefined, 'normal');

                    gy += 10;
                });

                // Total Summary Footer
                gy += 5;
                gmDoc.setFont(undefined, 'bold');
                gmDoc.text(`Total Leads Distributed Today: ${totalLeadsAssigned}`, 130, gy);

                const gmPdfBase64 = Buffer.from(gmDoc.output('arraybuffer')).toString('base64');

                // 🚀 GM Dynamic Message (All Staff List)
                let allPerformersText = "";
                summaryData.forEach((sd, index) => {
                    allPerformersText += `${index + 1}. ${sd.name} - ${sd.count} টি লিড\n`;
                });

                const gmMsg = `📊 *দৈনিক লিড ডিস্ট্রিবিউশন সামারি* 📊\n\nশ্রদ্ধেয় জেনারেল ম্যানেজার,\nবিগত ২৪ ঘণ্টায় আপনার টিমের মাঝে কে কয়টা লিড পেয়েছেন তাঁর পরিসংখ্যান এই মেসেজের সাথে যুক্ত PDF ফাইলে দেওয়া হলো।\n\n📌 *একনজরে স্টাফদের লিড সংখ্যা:*\n${allPerformersText}\n💡 *আপনার করণীয়:*\nআপনার টিম প্রতিটি লিড নিয়ে কাজ করছে কিনা তা যাচাই-বাছাই করুন।\n\n- *সিস্টেম অটোমেশন*\n🏢 AL ISLAH INT. RL-1628`;

                let gmPhoneStr = gmStaff.phone.replace(/\D/g, '');
                if (gmPhoneStr.length === 11 && gmPhoneStr.startsWith('01')) gmPhoneStr = '88' + gmPhoneStr;

                const gmPayload = {
                    token: token,
                    to: `+${gmPhoneStr}`,
                    document: gmPdfBase64,
                    filename: `Daily_Leads_Summary_GM.pdf`,
                    caption: gmMsg
                };

                try {
                    await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(gmPayload)
                    });
                } catch (err) {
                    console.error("GM WA Send Error:", err);
                }
            }
        }

        return NextResponse.json({ 
            success: true, 
            message: `Red alerts with PDFs sent automatically to ${sentCount} staff members, and Summary to GM.` 
        });

    } catch (error: any) {
        console.error("Daily Red Alert Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}