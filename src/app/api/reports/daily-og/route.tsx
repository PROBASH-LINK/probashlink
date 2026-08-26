// ফাইল পাথ: src/app/api/reports/daily-og/route.tsx
import { ImageResponse } from 'next/og';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'edge';

export async function GET() {
  try {
    // ১. আজকের দিনের শুরু (বাংলাদেশ টাইম)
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

    // ৩. নতুন লিডারবোর্ড লজিক অনুযায়ী ডাটা প্রসেসিং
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
        staffData[staff].updatedLeads += 1; // স্ট্যাটাস আপডেট বোনাস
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
      
      // 🚀 নতুন স্কোরিং ফর্মুলা (ওয়েবসাইটের সাথে হুবহু এক)
      let score = 100 - (s.uncalledLeads * 30) + (s.updatedLeads * 25) + (s.totalCalled * 15);
      score = Math.max(1, score);

      return {
        ...s,
        avgMins,
        convRate,
        score
      };
    });

    // স্কোর > কনভার্সন রেট > স্পিড অনুযায়ী সর্টিং
    const sorted = formattedData.sort((a, b) => b.score - a.score || b.convRate - a.convRate || a.avgMins - b.avgMins);
    
    const topPerformers = sorted.filter(s => s.totalCalled > 0 || s.updatedLeads > 0).slice(0, 3);
    const zeroPerformers = sorted.filter(s => s.totalCalled === 0 && s.updatedLeads === 0);

    const formatTime = (mins: number) => mins < 60 ? `${mins}m` : `${Math.floor(mins/60)}h ${mins%60}m`;

    // ৪. AL ISLAH INTERNATIONAL প্রিমিয়াম PNG ডিজাইন
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: '#f8fafc', padding: '40px', fontFamily: 'sans-serif' }}>
          
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '4px solid #2563eb', paddingBottom: '20px', marginBottom: '30px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <h1 style={{ fontSize: '46px', fontWeight: '900', color: '#1e3a8a', margin: 0 }}>AL ISLAH INTERNATIONAL</h1>
              <p style={{ fontSize: '22px', fontWeight: 'bold', color: '#64748b', margin: 0, marginTop: '6px' }}>Daily Staff Performance Leaderboard (RL-1628)</p>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#ffffff', backgroundColor: '#2563eb', padding: '10px 22px', borderRadius: '12px' }}>
              {new Date().toLocaleDateString('en-GB')}
            </div>
          </div>

          {/* Top 3 Performers */}
          <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#ffffff', padding: '28px', borderRadius: '24px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)', marginBottom: '24px' }}>
            <h2 style={{ fontSize: '30px', fontWeight: '900', color: '#2563eb', margin: 0, marginBottom: '18px', display: 'flex', alignItems: 'center' }}>
              🏆 Top 3 Performers (Today)
            </h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {topPerformers.length === 0 ? (
                 <p style={{ fontSize: '20px', color: '#94a3b8' }}>No calls or status updates recorded yet today.</p>
              ) : topPerformers.map((staff, i) => (
                <div key={staff.username} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#eff6ff', padding: '14px 20px', borderRadius: '16px', borderLeft: '8px solid #3b82f6' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <span style={{ fontSize: '32px' }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}</span>
                    <span style={{ fontSize: '26px', fontWeight: 'bold', color: '#1e40af' }}>{staff.username}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '32px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px', color: '#2563eb', fontWeight: 'bold' }}>Score</span>
                      <span style={{ fontSize: '26px', fontWeight: '900', color: '#1e3a8a' }}>{staff.score} pts</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px', color: '#2563eb', fontWeight: 'bold' }}>Conversion</span>
                      <span style={{ fontSize: '26px', fontWeight: '900', color: '#1e3a8a' }}>{staff.convRate}%</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px', color: '#2563eb', fontWeight: 'bold' }}>Avg Speed</span>
                      <span style={{ fontSize: '26px', fontWeight: '900', color: '#1e3a8a' }}>{formatTime(staff.avgMins)}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px', color: '#2563eb', fontWeight: 'bold' }}>Calls/Done</span>
                      <span style={{ fontSize: '26px', fontWeight: '900', color: '#1e3a8a' }}>{staff.updatedLeads}/{staff.totalAssigned}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Zero Performers */}
          <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#ffffff', padding: '24px', borderRadius: '24px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)' }}>
            <h2 style={{ fontSize: '26px', fontWeight: '900', color: '#ef4444', margin: 0, marginBottom: '16px', display: 'flex', alignItems: 'center' }}>
              ⚠️ Action Required (0 Calls / Updates)
            </h2>
            
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
              {zeroPerformers.length === 0 ? (
                <p style={{ fontSize: '18px', color: '#10b981', fontWeight: 'bold' }}>✅ All staff have started calling and updating their leads.</p>
              ) : zeroPerformers.map((staff) => (
                <div key={staff.username} style={{ display: 'flex', flexDirection: 'column', backgroundColor: '#fef2f2', padding: '12px 20px', borderRadius: '14px', border: '2px solid #fca5a5' }}>
                  <span style={{ fontSize: '22px', fontWeight: 'bold', color: '#991b1b' }}>{staff.username}</span>
                  <span style={{ fontSize: '16px', color: '#dc2626', marginTop: '4px', fontWeight: 'bold' }}>
                    {staff.totalAssigned} Leads Pending {staff.uncalledLeads >= 3 ? '🚨 (BLOCKED)' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'center', paddingTop: '16px' }}>
            <p style={{ fontSize: '16px', color: '#94a3b8', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '2px' }}>
              System Generated • AL ISLAH INTERNATIONAL (RL-1628)
            </p>
          </div>
        </div>
      ),
      { width: 1200, height: 800 }
    );
  } catch (error) {
    return new Response("Failed to generate image", { status: 500 });
  }
}