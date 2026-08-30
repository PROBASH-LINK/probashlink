// ফাইল পাথ: src/app/api/cron/daily-report/route.tsx
import { NextResponse } from 'next/server';
import { ImageResponse } from 'next/og';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const selectedCountry = searchParams.get('country') || 'All';
    const now = new Date();

    // ১. বাংলাদেশ সময় অনুযায়ী আজকের সঠিক শুরু (00:00:00 BDT) বের করা
    const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
    const startDateIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

    const todayDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka' }).format(now);
    const liveTimeStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(now);

    // ২. আজকের leads ফেচ (হুবহু পেজের ফিল্টারিং লজিক)
    let query = supabase
      .from('leads')
      .select('*')
      .gte('created_at', startDateIso);

    if (selectedCountry && selectedCountry !== "All") {
      query = query.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
    }

    const { data: leads, error: leadsError } = await query;

    // ৩. আজকের call logs ফেচ
    const { data: calls } = await supabase
      .from('lead_call_logs')
      .select('*')
      .gte('created_at', startDateIso)
      .order('created_at', { ascending: true });

    // ৪. পেজের হুবহু পারফরম্যান্স ক্যালকুলেশন
    const staffData: Record<string, any> = {};

    if (leads && leads.length > 0) {
      leads.forEach((lead: any) => {
        const staff = lead.assigned_to || "Unassigned";
        const staffKey = staff.toLowerCase().trim();

        if (!staffData[staffKey]) {
          staffData[staffKey] = { 
            username: staff, 
            totalAssigned: 0, 
            totalCalled: 0, 
            uncalledLeads: 0,
            updatedLeads: 0,
            totalResponseTimeMins: 0,
            totalInterested: 0 
          };
        }
        
        staffData[staffKey].totalAssigned += 1;

        if (lead.status === "New") {
          staffData[staffKey].uncalledLeads += 1;
        } else {
          staffData[staffKey].updatedLeads += 1;
        }

        if (lead.status === "Interested") {
          staffData[staffKey].totalInterested += 1;
        }

        const firstCall = calls?.find((c: any) => String(c.lead_id) === String(lead.id));
        if (firstCall) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(firstCall.created_at).getTime();
          const diffMins = Math.max(0, (callTime - leadTime) / (1000 * 60)); 

          staffData[staffKey].totalCalled += 1;
          staffData[staffKey].totalResponseTimeMins += diffMins;
        }
      });
    }

    const formattedData = Object.values(staffData).map((s: any) => {
      const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
      const convRate = s.totalAssigned > 0 ? Math.round((s.totalInterested / s.totalAssigned) * 100) : 0;
      
      let score = 100 - (s.uncalledLeads * 30) + (s.updatedLeads * 25) + (s.totalCalled * 15);
      score = Math.max(1, score);
      const isBlocked = s.uncalledLeads >= 5;

      return { 
        ...s, 
        avgResponseTime: avgMins,
        conversionRate: convRate,
        score,
        isBlocked
      };
    });

    const sortedResult = formattedData.sort((a: any, b: any) => {
      if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
      if (a.uncalledLeads !== b.uncalledLeads) return a.uncalledLeads - b.uncalledLeads;
      if (b.score !== a.score) return b.score - a.score;
      if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
      const aTime = a.totalCalled > 0 ? a.avgResponseTime : 999999;
      const bTime = b.totalCalled > 0 ? b.avgResponseTime : 999999;
      return aTime - bTime;
    });

    const formatMinsToReadable = (totalMins: number) => {
      if (totalMins === 0) return "N/A";
      if (totalMins < 60) return `${totalMins} Min`;
      const hours = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      return `${hours}h ${mins}m`;
    };

    const rowCount = Math.max(sortedResult.length, 1);
    const calculatedHeight = Math.max(490, 180 + rowCount * 56 + 70);

    // ৫. হুবহু ডিজাইন অনুযায়ী ছবি তৈরি
    const imageResponse = new ImageResponse(
      (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#ffffff',
            padding: '28px',
            fontFamily: 'sans-serif',
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              borderBottom: '2px solid #f1f5f9',
              paddingBottom: '16px',
              marginBottom: '18px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: '26px',
                fontWeight: 900,
                color: '#1e293b',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
              }}
            >
              AL ISLAH INTERNATIONAL
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                fontSize: '13px',
                fontWeight: 700,
                color: '#64748b',
                marginTop: '6px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  backgroundColor: '#ecfdf5',
                  color: '#059669',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 900,
                  border: '1px solid #a7f3d0',
                }}
              >
                {`🟢 LIVE UPDATED • ${liveTimeStr}`}
              </div>
              <div style={{ display: 'flex' }}>
                {`Staff Performance Leaderboard (RL-1628) • Country: ${selectedCountry} • Date: ${todayDate}`}
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: '100%',
              border: '1px solid #f1f5f9',
              borderRadius: '8px',
              overflow: 'hidden',
            }}
          >
            {/* Table Header */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #f1f5f9',
                padding: '12px 16px',
                fontSize: '11px',
                fontWeight: 900,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
              }}
            >
              <div style={{ display: 'flex', width: '8%', justifyContent: 'center' }}>Rank</div>
              <div style={{ display: 'flex', width: '22%' }}>Staff Member</div>
              <div style={{ display: 'flex', width: '10%', justifyContent: 'center' }}>Assigned</div>
              <div style={{ display: 'flex', width: '15%', justifyContent: 'center' }}>Updated / Called</div>
              <div style={{ display: 'flex', width: '15%', justifyContent: 'center' }}>Uncalled (New)</div>
              <div style={{ display: 'flex', width: '10%', justifyContent: 'center' }}>Conversion</div>
              <div style={{ display: 'flex', width: '10%', justifyContent: 'center' }}>Avg. Speed</div>
              <div style={{ display: 'flex', width: '10%', justifyContent: 'center' }}>Routing Status</div>
            </div>

            {/* Table Rows */}
            {sortedResult.length === 0 ? (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  padding: '40px',
                  color: '#94a3b8',
                  fontSize: '14px',
                  fontWeight: 700,
                }}
              >
                No performance data found for this period.
              </div>
            ) : (
              sortedResult.map((staff: any, idx: number) => {
                const isFirst = idx === 0 && !staff.isBlocked;
                const isBlocked = staff.isBlocked;

                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: '12px 16px',
                      borderBottom: idx === sortedResult.length - 1 ? 'none' : '1px solid #f1f5f9',
                      backgroundColor: isFirst ? '#fffdf5' : isBlocked ? '#fef2f2' : '#ffffff',
                      borderLeft: isBlocked ? '4px solid #ef4444' : 'none',
                      fontSize: '13px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        width: '8%',
                        justifyContent: 'center',
                        alignItems: 'center',
                        fontSize: !isBlocked && idx < 3 ? '18px' : '12px',
                        fontWeight: 900,
                        color: isBlocked ? '#ef4444' : '#94a3b8',
                      }}
                    >
                      {isBlocked ? `#${idx + 1}` : idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                    </div>

                    <div style={{ display: 'flex', width: '22%', fontWeight: 900, color: '#0f172a' }}>
                      {staff.username}
                    </div>

                    <div style={{ display: 'flex', width: '10%', justifyContent: 'center', fontWeight: 700, color: '#475569' }}>
                      {`${staff.totalAssigned}`}
                    </div>

                    <div style={{ display: 'flex', width: '15%', justifyContent: 'center' }}>
                      <div
                        style={{
                          display: 'flex',
                          backgroundColor: '#ecfdf5',
                          color: '#047857',
                          border: '1px solid #a7f3d0',
                          padding: '3px 12px',
                          borderRadius: '9999px',
                          fontSize: '12px',
                          fontWeight: 900,
                        }}
                      >
                        {`${staff.updatedLeads}`}
                      </div>
                    </div>

                    <div style={{ display: 'flex', width: '15%', justifyContent: 'center' }}>
                      {staff.uncalledLeads >= 5 ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            backgroundColor: '#fee2e2',
                            color: '#b91c1c',
                            border: '1px solid #fca5a5',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '11px',
                            fontWeight: 900,
                          }}
                        >
                          {`🛡️ ${staff.uncalledLeads} (Blocked)`}
                        </div>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            backgroundColor: '#f1f5f9',
                            color: '#334155',
                            padding: '2px 10px',
                            borderRadius: '9999px',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          {`${staff.uncalledLeads}`}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', width: '10%', justifyContent: 'center' }}>
                      <div
                        style={{
                          display: 'flex',
                          padding: '3px 12px',
                          borderRadius: '9999px',
                          fontSize: '12px',
                          fontWeight: 900,
                          backgroundColor: staff.conversionRate >= 15 ? '#ecfdf5' : staff.conversionRate >= 5 ? '#eff6ff' : '#f8fafc',
                          color: staff.conversionRate >= 15 ? '#047857' : staff.conversionRate >= 5 ? '#1d4ed8' : '#334155',
                          border: staff.conversionRate >= 15 ? '1px solid #d1fae5' : staff.conversionRate >= 5 ? '1px solid #dbeafe' : '1px solid #f1f5f9',
                        }}
                      >
                        {`${staff.conversionRate}%`}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        width: '10%',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontSize: '13px',
                        color: staff.totalCalled === 0 ? '#cbd5e1' : '#2563eb',
                      }}
                    >
                      {formatMinsToReadable(staff.avgResponseTime)}
                    </div>

                    <div style={{ display: 'flex', width: '10%', justifyContent: 'center' }}>
                      {staff.isBlocked ? (
                        <div
                          style={{
                            display: 'flex',
                            backgroundColor: '#ef4444',
                            color: '#ffffff',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: 900,
                            textTransform: 'uppercase',
                          }}
                        >
                          {`❌ Lead Blocked (${staff.uncalledLeads} New)`}
                        </div>
                      ) : idx < 3 && staff.uncalledLeads === 0 ? (
                        <div
                          style={{
                            display: 'flex',
                            backgroundColor: '#10b981',
                            color: '#ffffff',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: 900,
                            textTransform: 'uppercase',
                          }}
                        >
                          {`⚡ Top Priority (${staff.score} pts)`}
                        </div>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                          }}
                        >
                          {`Active (${staff.score} pts)`}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Sorting Hierarchy Note */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              marginTop: '16px',
              borderTop: '1px solid #f1f5f9',
              paddingTop: '12px',
              fontSize: '10px',
              fontWeight: 700,
              color: '#94a3b8',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Sorting Hierarchy: Non-Blocked First ➔ Fewest Uncalled Leads ➔ Highest Score ➔ 5+ Uncalled = Bottom Blocked
          </div>
        </div>
      ),
      {
        width: 1000,
        height: calculatedHeight,
      }
    );

    // ৬. ইমেজ বাফারে রূপান্তর ও স্টোরেজে আপলোড
    const arrayBuffer = await imageResponse.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);

    const fileName = `live_leaderboard_${Date.now()}.png`;
    const { error: uploadError } = await supabase.storage
      .from('receipts')
      .upload(fileName, imageBuffer, { 
        contentType: 'image/png', 
        upsert: true,
        cacheControl: '0' 
      });

    let imageUrl = '';
    if (!uploadError) {
      const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
      imageUrl = publicUrlData.publicUrl;
    } else {
      imageUrl = `data:image/png;base64,${imageBuffer.toString('base64')}`;
    }

    // ৭. WhatsApp মেসেজ পাঠানো
    const instanceId = 'instance165313';
    const token = 'j4wmrhbthtv5m0w5';
    const targetGroup = '120363071218491589@g.us'; 
    const caption = `📊 *Live Performance Update* (${liveTimeStr})\n🏢 AL ISLAH INT. (RL-1628)`;

    const waParams = new URLSearchParams();
    waParams.append('token', token);
    waParams.append('to', targetGroup);
    waParams.append('image', imageUrl);
    waParams.append('caption', caption);

    const waRes = await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: waParams.toString()
    });

    const waData = await waRes.json();

    return NextResponse.json({ 
      success: true, 
      message: "Latest real-time leaderboard report sent to WhatsApp!", 
      liveTime: liveTimeStr,
      ultramsg_response: waData 
    });
  } catch (error: any) {
    console.error("Cron Job Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}