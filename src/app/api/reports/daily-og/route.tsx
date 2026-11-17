// ফাইল পাথ: src/app/api/reports/daily-og/route.tsx
import { ImageResponse } from 'next/og';
import { requirePermission, accessFailure } from '@/lib/security/access';
import { projectReportFonts } from '@/lib/theme/report-fonts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type StaffMetrics = {
  username: string; totalAssigned: number; totalCalled: number; uncalledLeads: number;
  updatedLeads: number; totalResponseTimeMins: number; totalInterested: number;
};
type LeaderboardRow = StaffMetrics & {
  avgResponseTime: number; conversionRate: number; score: number; isBlocked: boolean;
};
type Lead = { id: number | string; assigned_to: string | null; status: string; created_at: string };
type Call = { lead_id: number | string; created_at: string };

export async function GET(request: Request) {
  try {
    const { supabase } = await requirePermission('reports.read',request);
    // বাংলাদেশ সময় অনুযায়ী আজকের শুরু (00:00 BDT) বের করা
    const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    const startDateIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

    // লিডস ও কল লগস ফেচ
    const { data: leads } = await supabase
      .from('leads')
      .select('id,assigned_to,status,created_at')
      .gte('created_at', startDateIso);

    const { data: calls } = await supabase
      .from('lead_call_logs')
      .select('lead_id,created_at')
      .gte('created_at', startDateIso)
      .order('created_at', { ascending: true });

    const staffData: Record<string, StaffMetrics> = {};

    if (leads && leads.length > 0) {
      leads.forEach((lead: Lead) => {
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

        const firstCall = calls?.find((c: Call) => String(c.lead_id) === String(lead.id));
        if (firstCall) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(firstCall.created_at).getTime();
          const diffMins = Math.max(0, (callTime - leadTime) / (1000 * 60));

          staffData[staffKey].totalCalled += 1;
          staffData[staffKey].totalResponseTimeMins += diffMins;
        }
      });
    }

    const formattedData = Object.values(staffData).map((s) => {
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

    const sortedResult = formattedData.sort((a, b) => {
      if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
      if (a.uncalledLeads !== b.uncalledLeads) return a.uncalledLeads - b.uncalledLeads;
      if (b.score !== a.score) return b.score - a.score;
      if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
      const aTime = a.totalCalled > 0 ? a.avgResponseTime : 999999;
      const bTime = b.totalCalled > 0 ? b.avgResponseTime : 999999;
      return aTime - bTime;
    });

    const todayDate = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' });

    return new ImageResponse(
      renderLeaderboard(sortedResult, todayDate),
      {
        width: 1050,
        height: 650,
        fonts: await projectReportFonts(),
      }
    );
  } catch (error) {
    return accessFailure(error);
  }
}

function renderLeaderboard(sortedResult: LeaderboardRow[], todayDate: string) {
    const formatMins = (mins: number) => {
      if (mins === 0) return "N/A";
      if (mins < 60) return `${mins} Min`;
      return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    };

  return (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#ffffff',
            padding: '30px',
            fontFamily: 'Hind Siliguri',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '16px', marginBottom: '20px' }}>
            <h1 style={{ fontSize: '28px', fontWeight: 900, color: '#1e293b', margin: 0, textTransform: 'uppercase', letterSpacing: '1px' }}>
              AL ISLAH INTERNATIONAL
            </h1>
            <p style={{ fontSize: '14px', fontWeight: 700, color: '#64748b', marginTop: '6px', margin: 0 }}>
              Staff Performance Leaderboard (RL-1628) • Country: All • Date: {todayDate}
            </p>
          </div>

          {/* Table */}
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
            {/* Table Header */}
            <div style={{ display: 'flex', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '12px 16px', fontSize: '12px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
              <div style={{ width: '8%', textAlign: 'center' }}>Rank</div>
              <div style={{ width: '22%' }}>Staff Member</div>
              <div style={{ width: '12%', textAlign: 'center' }}>Assigned</div>
              <div style={{ width: '14%', textAlign: 'center' }}>Updated</div>
              <div style={{ width: '14%', textAlign: 'center' }}>Uncalled (New)</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Conversion</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Avg Speed</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Status</div>
            </div>

            {/* Table Rows */}
            {sortedResult.length === 0 ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '30px', color: '#94a3b8', fontSize: '16px', fontWeight: 700 }}>
                No performance data found for today.
              </div>
            ) : (
              sortedResult.slice(0, 10).map((staff, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '12px 16px',
                    borderBottom: idx === sortedResult.length - 1 ? 'none' : '1px solid #f1f5f9',
                    backgroundColor: idx === 0 && !staff.isBlocked ? '#fffbeb' : staff.isBlocked ? '#fef2f2' : '#ffffff',
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                >
                  <div style={{ width: '8%', textAlign: 'center', fontSize: idx < 3 && !staff.isBlocked ? '18px' : '13px', color: staff.isBlocked ? '#ef4444' : '#64748b' }}>
                    {staff.isBlocked ? `#${idx + 1}` : idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                  </div>
                  <div style={{ width: '22%', fontWeight: 900, color: '#0f172a' }}>{staff.username}</div>
                  <div style={{ width: '12%', textAlign: 'center', color: '#475569' }}>{staff.totalAssigned}</div>
                  <div style={{ width: '14%', display: 'flex', justifyContent: 'center' }}>
                    <span style={{ backgroundColor: '#ecfdf5', color: '#047857', padding: '2px 10px', borderRadius: '12px', border: '1px solid #a7f3d0' }}>
                      {staff.updatedLeads}
                    </span>
                  </div>
                  <div style={{ width: '14%', display: 'flex', justifyContent: 'center' }}>
                    <span style={{
                      backgroundColor: staff.uncalledLeads >= 5 ? '#fee2e2' : '#f1f5f9',
                      color: staff.uncalledLeads >= 5 ? '#b91c1c' : '#334155',
                      padding: '2px 10px',
                      borderRadius: '12px',
                      border: staff.uncalledLeads >= 5 ? '1px solid #fca5a5' : 'none'
                    }}>
                      {staff.uncalledLeads >= 5 ? `🛡️ ${staff.uncalledLeads} (Blocked)` : staff.uncalledLeads}
                    </span>
                  </div>
                  <div style={{ width: '10%', textAlign: 'center', color: '#047857' }}>{staff.conversionRate}%</div>
                  <div style={{ width: '10%', textAlign: 'center', color: '#2563eb' }}>{formatMins(staff.avgResponseTime)}</div>
                  <div style={{ width: '10%', display: 'flex', justifyContent: 'center' }}>
                    <span style={{
                      fontSize: '10px',
                      padding: '3px 6px',
                      borderRadius: '6px',
                      backgroundColor: staff.isBlocked ? '#ef4444' : idx < 3 && staff.uncalledLeads === 0 ? '#10b981' : '#eff6ff',
                      color: staff.isBlocked || (idx < 3 && staff.uncalledLeads === 0) ? '#ffffff' : '#1d4ed8'
                    }}>
                      {staff.isBlocked ? 'Blocked' : idx < 3 && staff.uncalledLeads === 0 ? 'Top' : 'Active'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
}
