// ফাইল পাথ: src/app/api/reports/daily-og/route.tsx
import { ImageResponse } from 'next/og';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'edge';

export async function GET() {
  try {
    // ১. আজকের দিনের তারিখ (বাংলাদেশ টাইম)
    const dhakaTime = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
    dhakaTime.setHours(0, 0, 0, 0);
    const startDate = dhakaTime.toISOString();

    // ২. লিড এবং কল লগ ফেচ করা
    const { data: leads } = await supabase
      .from('leads')
      .select('id, created_at, assigned_to, status')
      .gte('created_at', startDate);

    const leadIds = leads?.map(l => l.id) || [];
    const { data: calls } = await supabase
      .from('lead_call_logs')
      .select('lead_id, created_at')
      .in('lead_id', leadIds)
      .order('created_at', { ascending: true });

    // ৩. ডাটা প্রসেসিং ও পারফরম্যান্স গণনা
    const staffData: any = {};
    leads?.forEach(lead => {
      const staff = lead.assigned_to || "Unassigned";
      if (!staffData[staff]) {
        staffData[staff] = { 
          username: staff, 
          totalAssigned: 0, 
          totalCalled: 0, 
          uncalledLeads: 0,
          updatedLeads: 0,
          totalResponseTimeMins: 0, 
          totalInterested: 0 
        };
      }
      
      staffData[staff].totalAssigned += 1;

      if (lead.status === "New") {
        staffData[staff].uncalledLeads += 1;
      } else {
        staffData[staff].updatedLeads += 1;
      }

      if (lead.status === "Interested") {
        staffData[staff].totalInterested += 1;
      }

      const firstCall = calls?.find(c => c.lead_id === lead.id);
      if (firstCall) {
        const leadTime = new Date(lead.created_at).getTime();
        const callTime = new Date(firstCall.created_at).getTime();
        let diffMins = Math.max(0, (callTime - leadTime) / (1000 * 60));
        staffData[staff].totalCalled += 1;
        staffData[staff].totalResponseTimeMins += diffMins;
      }
    });

    const formattedData = Object.values(staffData).map((s: any) => {
      const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
      const convRate = s.totalAssigned > 0 ? Math.round((s.totalInterested / s.totalAssigned) * 100) : 0;
      let score = 100 - (s.uncalledLeads * 30) + (s.updatedLeads * 25) + (s.totalCalled * 15);
      score = Math.max(1, score);

      return {
        ...s,
        avgMins,
        convRate,
        score
      };
    });

    // সর্টিং
    const sorted = formattedData.sort((a, b) => b.score - a.score || b.convRate - a.convRate || a.avgMins - b.avgMins);
    
    const topPerformers = sorted.filter(s => s.totalCalled > 0 || s.updatedLeads > 0).slice(0, 3);
    const zeroPerformers = sorted.filter(s => s.totalCalled === 0 && s.updatedLeads === 0);

    const formatTime = (mins: number) => mins < 60 ? `${mins}m` : `${Math.floor(mins/60)}h ${mins%60}m`;

    // 🎨 ৪. প্রিমিয়াম ফুল-ভিউ PNG ডিজাইন (1200 x 960 পারফেক্ট সাইজ)
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: '#0f172a', padding: '36px 44px', fontFamily: 'sans-serif' }}>
          
          {/* ================= HEADER ================= */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e293b', padding: '20px 28px', borderRadius: '20px', border: '1px solid #334155', marginBottom: '22px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '32px' }}>🏢</span>
                <h1 style={{ fontSize: '36px', fontWeight: '900', color: '#ffffff', margin: 0, letterSpacing: '-0.5px' }}>
                  AL ISLAH INTERNATIONAL
                </h1>
              </div>
              <p style={{ fontSize: '15px', fontWeight: 'bold', color: '#94a3b8', margin: 0, marginTop: '4px', textTransform: 'uppercase', letterSpacing: '1.5px' }}>
                Daily Staff Performance Leaderboard • RL-1628
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', backgroundColor: '#2563eb', padding: '10px 22px', borderRadius: '14px', boxShadow: '0 4px 12px rgba(37,99,235,0.4)' }}>
              <span style={{ fontSize: '18px', fontWeight: '900', color: '#ffffff' }}>
                📅 {new Date().toLocaleDateString('en-GB')}
              </span>
            </div>
          </div>

          {/* ================= TOP 3 PERFORMERS ================= */}
          <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#1e293b', padding: '24px 28px', borderRadius: '22px', border: '1px solid #334155', marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '22px', fontWeight: '900', color: '#38bdf8', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                🏆 Top Performers of the Day
              </h2>
              <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#64748b', textTransform: 'uppercase' }}>
                Ranked by Conversion % & Speed
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {topPerformers.length === 0 ? (
                 <div style={{ display: 'flex', padding: '20px', backgroundColor: '#0f172a', borderRadius: '14px', justifyContent: 'center' }}>
                   <p style={{ fontSize: '16px', color: '#64748b', margin: 0 }}>No calls or status updates recorded yet today.</p>
                 </div>
              ) : topPerformers.map((staff, i) => {
                // মেডেল ও কালার থিম
                const isFirst = i === 0;
                const isSecond = i === 1;
                const cardBg = isFirst ? '#1e3a5f' : isSecond ? '#1e2d42' : '#1e2638';
                const borderColor = isFirst ? '#f59e0b' : isSecond ? '#94a3b8' : '#cd7f32';
                const medalEmoji = isFirst ? '🥇' : isSecond ? '🥈' : '🥉';
                const medalText = isFirst ? '#fbbf24' : isSecond ? '#e2e8f0' : '#f97316';

                return (
                  <div key={staff.username} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: cardBg, padding: '14px 22px', borderRadius: '16px', border: `2px solid ${borderColor}` }}>
                    
                    {/* Rank & Name */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <span style={{ fontSize: '32px' }}>{medalEmoji}</span>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontSize: '22px', fontWeight: '900', color: '#ffffff' }}>{staff.username}</span>
                        <span style={{ fontSize: '12px', fontWeight: 'bold', color: medalText, textTransform: 'uppercase' }}>
                          {isFirst ? '★ 1st Champion' : isSecond ? '★ 2nd Place' : '★ 3rd Place'}
                        </span>
                      </div>
                    </div>

                    {/* Stats Metrics */}
                    <div style={{ display: 'flex', gap: '32px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 'bold', textTransform: 'uppercase' }}>Conversion</span>
                        <span style={{ fontSize: '24px', fontWeight: '900', color: '#4ade80' }}>{staff.convRate}%</span>
                      </div>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 'bold', textTransform: 'uppercase' }}>Avg Speed</span>
                        <span style={{ fontSize: '24px', fontWeight: '900', color: '#38bdf8' }}>{formatTime(staff.avgMins)}</span>
                      </div>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 'bold', textTransform: 'uppercase' }}>Calls / Leads</span>
                        <span style={{ fontSize: '24px', fontWeight: '900', color: '#ffffff' }}>{staff.updatedLeads}/{staff.totalAssigned}</span>
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          </div>

          {/* ================= ZERO CALLS / ACTION REQUIRED ================= */}
          <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#1e293b', padding: '20px 28px', borderRadius: '22px', border: '1px solid #334155' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: '900', color: '#f87171', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', textTransform: 'uppercase' }}>
                ⚠️ Action Required (0 Calls Made)
              </h2>
              <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#ef4444' }}>
                Please call pending leads immediately
              </span>
            </div>
            
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {zeroPerformers.length === 0 ? (
                <div style={{ display: 'flex', padding: '12px 20px', backgroundColor: '#064e3b', borderRadius: '12px', width: '100%' }}>
                  <p style={{ fontSize: '15px', color: '#6ee7b7', fontWeight: 'bold', margin: 0 }}>
                    ✅ Great job! All assigned staff have started calling their leads today.
                  </p>
                </div>
              ) : zeroPerformers.map((staff) => (
                <div key={staff.username} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#450a0a', padding: '10px 18px', borderRadius: '12px', border: '1px solid #dc2626' }}>
                  <span style={{ fontSize: '16px', fontWeight: '900', color: '#ffffff' }}>👤 {staff.username}</span>
                  <span style={{ fontSize: '13px', color: '#fca5a5', fontWeight: 'bold', backgroundColor: '#7f1d1d', padding: '2px 8px', borderRadius: '6px' }}>
                    {staff.totalAssigned} Pending {staff.uncalledLeads >= 3 ? '🚨' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* ================= FOOTER ================= */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', padding: '0 8px' }}>
            <p style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase', margin: 0, letterSpacing: '1px' }}>
              AL ISLAH INTERNATIONAL (RL-1628) • Official Daily Analytics
            </p>
            <p style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold', margin: 0 }}>
              Auto Generated at 3:00 PM
            </p>
          </div>

        </div>
      ),
      { width: 1200, height: 960 }
    );
  } catch (error) {
    return new Response("Failed to generate image", { status: 500 });
  }
}