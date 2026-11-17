"use client";

import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import {
  Loader2,
  Search,
  Download,
  BarChart3,
  ShieldAlert,
  Activity,
  Calendar,
  User,
  RefreshCw,
  Layers,
  Clock,
  Globe
} from "lucide-react";

interface ActivityLog {
  id: string;
  user_name: string;
  user_role?: string;
  action_type: string;
  category: "Finance" | "Customer" | "Kafala" | "Visa" | "Exit" | "Jawazat" | "Staff" | "Security" | "General";
  details: string;
  ip_address?: string;
  created_at: string;
}

export default function ActivityReportsPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");

  useEffect(() => {
    const controller = new AbortController();
    void readActivityLogs(controller.signal).then(data => {
      if (!controller.signal.aborted) { setLogs(data); setLoading(false); }
    }).catch(() => {
      if (!controller.signal.aborted) { toast.error("Could not load activity logs."); setLoading(false); }
    });
    return () => controller.abort();
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    setRefreshing(true);
    try { setLogs(await readActivityLogs()); }
    catch { toast.error("Could not refresh activity logs."); }
    finally { setLoading(false); setRefreshing(false); }
  };

  // 📥 ওয়ার্কিং CSV এক্সপোর্ট ফাংশন
  const handleExportCSV = () => {
    if (filteredLogs.length === 0) {
      toast.error("No logs found to export!");
      return;
    }

    const headers = ["Log ID", "Date & Time", "Officer/User", "Role", "Department", "Action Type", "Activity Details", "IP Address"];

    const rows = filteredLogs.map((log, index) => [
      `"${log.id || index + 1}"`,
      `"${new Date(log.created_at).toLocaleString()}"`,
      `"${log.user_name || 'System'}"`,
      `"${log.user_role || 'Staff'}"`,
      `"${log.category}"`,
      `"${log.action_type}"`,
      `"${(log.details || '').replace(/"/g, '""')}"`,
      `"${log.ip_address || '127.0.0.1'}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ksa_activity_audit_logs_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("CSV Audit Log Exported Successfully!");
  };

  // 📊 লগ পরিসংখ্যান ক্যালকুলেশন
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const total = logs.length;
    const todayCount = logs.filter(l => l.created_at && l.created_at.startsWith(todayStr)).length;
    const financeCount = logs.filter(l => l.category === 'Finance').length;
    const opsCount = logs.filter(l => ['Kafala', 'Visa', 'Exit', 'Jawazat', 'Customer'].includes(l.category)).length;

    return { total, todayCount, financeCount, opsCount };
  }, [logs]);

  // ফিল্টারিং লজিক
  const filteredLogs = logs.filter(log => {
    const matchSearch =
      log.user_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action_type?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.details?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.ip_address?.includes(searchTerm);

    const matchCategory = categoryFilter === "ALL" || log.category === categoryFilter;

    let matchDate = true;
    if (dateFilter === "TODAY") {
      const todayStr = new Date().toISOString().split("T")[0];
      matchDate = Boolean(log.created_at && log.created_at.startsWith(todayStr));
    } else if (dateFilter === "WEEK") {
      const past7Days = new Date();
      past7Days.setDate(past7Days.getDate() - 7);
      matchDate = new Date(log.created_at) >= past7Days;
    }

    return matchSearch && matchCategory && matchDate;
  });

  // ক্যাটাগরি ভিত্তিক ব্যাজ স্টাইলিং
  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case "Finance":
        return "bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-200";
      case "Kafala":
        return "bg-surface-indigo-50 text-ink-indigo-700 border-line-indigo-200";
      case "Visa":
        return "bg-surface-purple-50 text-ink-purple-700 border-line-purple-200";
      case "Exit":
        return "bg-surface-orange-50 text-ink-orange-700 border-line-orange-200";
      case "Jawazat":
        return "bg-surface-blue-50 text-ink-blue-700 border-line-blue-200";
      case "Customer":
        return "bg-surface-teal-50 text-ink-teal-700 border-line-teal-200";
      case "Staff":
        return "bg-surface-cyan-50 text-ink-cyan-700 border-line-cyan-200";
      case "Security":
        return "bg-surface-rose-50 text-ink-rose-700 border-line-rose-200";
      default:
        return "bg-surface-gray-50 text-ink-gray-700 border-line-gray-200";
    }
  };

  return (
    <div className="w-full relative pb-20 space-y-6">
      <Toaster position="top-center" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface-white p-5 rounded-2xl border border-line-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-surface-rose-50 text-ink-rose-600 rounded-2xl border border-line-rose-100">
              <BarChart3 size={26}/>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-ink-gray-900">System Activity & Audit Logs</h1>
              <p className="text-xs sm:text-sm text-ink-gray-500 mt-0.5">
                Real-time staff activities, security events & database audit trail in <span className="font-mono font-bold text-ink-rose-700 bg-surface-rose-50 px-2 py-0.5 rounded border border-line-rose-200">ksa_activity_logs</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={handleRefresh}
            className="p-2.5 bg-surface-gray-50 hover:bg-surface-gray-100 text-ink-gray-700 rounded-xl border border-line-gray-200 transition text-xs font-bold flex items-center gap-1.5"
            title="Refresh Logs"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""}/> Refresh
          </button>

          <button
            onClick={handleExportCSV}
            className="flex-1 sm:flex-none px-5 py-2.5 bg-action-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-2"
          >
            <Download size={16}/> Export CSV Log
          </button>
        </div>
      </div>

      {/* 📊 Activity Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-action-rose-600 text-white p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-rose-200">Total System Logs</p>
          <h3 className="text-2xl sm:text-3xl font-black mt-2">{stats.total}</h3>
          <p className="text-xs print:text-[11px] text-rose-200 mt-1">📊 Recorded actions</p>
        </div>

        <div className="bg-surface-white border border-line-gray-100 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-ink-gray-600">Today&apos;s Actions</p>
          <h3 className="text-2xl sm:text-3xl font-black text-ink-emerald-700 mt-2">{stats.todayCount}</h3>
          <p className="text-xs print:text-[11px] text-ink-emerald-700 font-semibold mt-1">⚡ Live today</p>
        </div>

        <div className="bg-surface-white border border-line-gray-100 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-ink-gray-600">Finance Logs</p>
          <h3 className="text-2xl sm:text-3xl font-black text-ink-indigo-600 mt-2">{stats.financeCount}</h3>
          <p className="text-xs print:text-[11px] text-ink-indigo-600 font-semibold mt-1">🧾 Receipts & fees</p>
        </div>

        <div className="bg-surface-white border border-line-gray-100 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-ink-gray-600">Operations Logs</p>
          <h3 className="text-2xl sm:text-3xl font-black text-ink-blue-700 mt-2">{stats.opsCount}</h3>
          <p className="text-xs print:text-[11px] text-ink-blue-700 font-semibold mt-1">📁 Services & clients</p>
        </div>
      </div>

      {/* 🔍 Search & Multi-Filters */}
      <div className="bg-surface-white p-4 rounded-2xl border border-line-gray-100 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
          <input
            type="text"
            placeholder="Search by Officer name, action, details, IP address..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-surface-gray-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-xs sm:text-sm font-medium"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2.5 bg-surface-gray-50 border rounded-xl text-xs sm:text-sm font-bold text-ink-gray-700 outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
          >
            <option value="ALL">All Categories ({logs.length})</option>
            <option value="Finance">Finance 🧾</option>
            <option value="Customer">Customer 👥</option>
            <option value="Kafala">Kafala 🏢</option>
            <option value="Visa">Visa 🛂</option>
            <option value="Exit">Exit ✈️</option>
            <option value="Jawazat">Jawazat 📄</option>
            <option value="Staff">Staff 🧑‍💼</option>
            <option value="Security">Security 🔒</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3.5 py-2.5 bg-surface-gray-50 border rounded-xl text-xs sm:text-sm font-bold text-ink-gray-700 outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
          >
            <option value="ALL">All Time</option>
            <option value="TODAY">Today Only</option>
            <option value="WEEK">Last 7 Days</option>
          </select>
        </div>
      </div>

      {/* 📱💻 Audit Logs Table & Mobile Cards */}
      <div className="bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2">
            <Loader2 className="animate-spin text-ink-rose-600" size={36}/>
            <span className="text-xs font-bold text-ink-gray-600">Loading audit activity logs...</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-16 text-center text-ink-gray-600 text-sm p-6">
            No activity logs found in <span className="font-mono font-bold">ksa_activity_logs</span> matching your search.
          </div>
        ) : (
          <>
            {/* 📱 Mobile Card View */}
            <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
              {filteredLogs.map((log) => (
                <div key={log.id} className="p-4 bg-surface-gray-50 rounded-2xl border border-line-gray-200 space-y-2.5">
                  <div className="flex justify-between items-start">
                    <span className={`text-xs print:text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md border ${getCategoryBadge(log.category)}`}>
                      {log.category}
                    </span>
                    <span className="text-xs print:text-[10px] font-mono text-ink-gray-600 flex items-center gap-1">
                      <Clock size={10}/> {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div>
                    <h4 className="font-black text-ink-gray-900 text-sm">{log.action_type}</h4>
                    <p className="text-xs text-ink-gray-600 mt-1 leading-relaxed">{log.details}</p>
                  </div>

                  <div className="flex justify-between items-center text-xs print:text-[11px] pt-2 border-t border-line-gray-200 text-ink-gray-500 font-medium">
                    <span className="flex items-center gap-1 text-ink-gray-800 font-bold">
                      <User size={12} className="text-ink-rose-600"/> {log.user_name}
                    </span>
                    <span className="font-mono text-ink-gray-600 text-xs print:text-[10px]">
                      {log.ip_address || "127.0.0.1"}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* 💻 Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-surface-gray-50 text-ink-gray-500 font-black border-b border-line-gray-200 uppercase text-xs print:text-[10px] tracking-widest">
                  <tr>
                    <th className="px-6 py-4">Timestamp & Date</th>
                    <th className="px-6 py-4">Officer / User</th>
                    <th className="px-6 py-4">Category</th>
                    <th className="px-6 py-4">Action Type</th>
                    <th className="px-6 py-4">Activity Details</th>
                    <th className="px-6 py-4">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-gray-100">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-rose-50/20 transition">

                      {/* Timestamp */}
                      <td className="px-6 py-4">
                        <p className="font-mono text-xs font-bold text-ink-gray-800">
                          {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </p>
                        <p className="text-xs print:text-[10px] text-ink-gray-600 font-semibold mt-0.5">
                          📅 {new Date(log.created_at).toLocaleDateString()}
                        </p>
                      </td>

                      {/* User / Staff */}
                      <td className="px-6 py-4">
                        <p className="font-black text-ink-gray-900">{log.user_name}</p>
                        <span className="text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase">
                          {log.user_role || "STAFF"}
                        </span>
                      </td>

                      {/* Category Badge */}
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${getCategoryBadge(log.category)}`}>
                          {log.category}
                        </span>
                      </td>

                      {/* Action Type */}
                      <td className="px-6 py-4 font-black text-ink-gray-800 text-xs">
                        {log.action_type}
                      </td>

                      {/* Activity Details */}
                      <td className="px-6 py-4 text-xs font-medium text-ink-gray-600 max-w-[320px] truncate" title={log.details}>
                        {log.details}
                      </td>

                      {/* IP Address */}
                      <td className="px-6 py-4 font-mono text-xs text-ink-gray-600">
                        {log.ip_address || "127.0.0.1"}
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

    </div>
  );
}

async function readActivityLogs(signal?: AbortSignal): Promise<ActivityLog[]> {
  let query = supabase.from('ksa_activity_logs').select('*').order('created_at', {ascending: false});
  if (signal) query = query.abortSignal(signal);
  const {data, error} = await query;
  if (error) throw error;
  return (data ?? []) as ActivityLog[];
}
