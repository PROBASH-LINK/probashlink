// ফাইল পাথ: src/app/api/cron/gm-lead-summary/route.ts

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { jsPDF } from 'jspdf'; 

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        // ১. GM (lemon56) এর নাম্বার বের করা
        const { data: gmStaff } = await supabase.from('staff_list').select('name, phone').eq('username', 'lemon56').maybeSingle();

        if (!gmStaff || !gmStaff.phone) {
            return NextResponse.json({ message: "GM (lemon56) not found or no phone number." });
        }

        // ২. গত ২৪ ঘণ্টার লিড বের করা
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentLeads } = await supabase
            .from('leads')
            .select('assigned_to')
            .gte('created_at', yesterday);

        if (!recentLeads || recentLeads.length === 0) {
            return NextResponse.json({ message: "No leads found in the last 24 hours." });
        }

        // ৩. স্টাফ লিস্ট নিয়ে আসা (নাম মেলানোর জন্য)
        const { data: staffList } = await supabase.from('staff_list').select('name, username');

        // ৪. লিড কাউন্ট করা
        const groupedLeads: Record<string, number> = {};
        recentLeads.forEach(lead => {
            if (lead.assigned_to) {
                groupedLeads[lead.assigned_to] = (groupedLeads[lead.assigned_to] || 0) + 1;
            }
        });

        // ৫. লিস্ট সাজানো (বড় থেকে ছোট)
        const summaryData = Object.keys(groupedLeads).map(username => {
            const staff = staffList?.find(s => s.username === username);
            return {
                name: staff ? staff.name : username,
                count: groupedLeads[username]
            };
        }).sort((a, b) => b.count - a.count);

        if (summaryData.length === 0) {
            return NextResponse.json({ message: "No summary data to send." });
        }

        // ৬. 📄 GM PDF Generation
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

        // 🚀 ৭. GM Dynamic Message (All Staff List)
        let allPerformersText = "";
        summaryData.forEach((sd, index) => {
            allPerformersText += `${index + 1}. ${sd.name} - ${sd.count} টি লিড\n`;
        });

        const gmMsg = `📊 *দৈনিক লিড ডিস্ট্রিবিউশন সামারি* 📊\n\nশ্রদ্ধেয় জেনারেল ম্যানেজার,\nবিগত ২৪ ঘণ্টায় আপনার টিমের মাঝে কে কয়টা লিড পেয়েছেন তাঁর পরিসংখ্যান এই মেসেজের সাথে যুক্ত PDF ফাইলে দেওয়া হলো।\n\n📌 *একনজরে স্টাফদের লিড সংখ্যা:*\n${allPerformersText}\n💡 *আপনার করণীয়:*\nআপনার টিম প্রতিটি লিড নিয়ে কাজ করছে কিনা তা যাচাই-বাছাই করুন।\n\n- *সিস্টেম অটোমেশন*\n🏢 AL ISLAH INT. RL-1628`;

        let gmPhoneStr = gmStaff.phone.replace(/\D/g, '');
        if (gmPhoneStr.length === 11 && gmPhoneStr.startsWith('01')) gmPhoneStr = '88' + gmPhoneStr;

        // 🚀 Updated API Credentials
        const instanceId = 'instance165313';
        const token = 'j4wmrhbthtv5m0w5';

        const gmPayload = {
            token: token,
            to: `+${gmPhoneStr}`,
            document: gmPdfBase64,
            filename: `Daily_Leads_Summary_GM.pdf`,
            caption: gmMsg
        };

        await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(gmPayload)
        });

        return NextResponse.json({
            success: true,
            message: `GM Summary sent successfully to lemon56.`
        });

    } catch (error: any) {
        console.error("GM Summary Cron Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}