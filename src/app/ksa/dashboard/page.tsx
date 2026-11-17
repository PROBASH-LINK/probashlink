"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import {
  Users,
  Building,
  ShieldCheck,
  Plane,
  FileText,
  Globe,
  Receipt,
  UserCheck,
  Tags,
  BarChart3,
  RefreshCw,
  Loader2
} from "lucide-react";

async function readDashboardCounts() {
      const [custRes, recRes, staffRes, catRes, actRes] = await Promise.all([
        supabase.from('ksa_customer_list').select('service_type'),
        supabase.from('ksa_money_receipts').select('id', { count: 'exact', head: true }),
        supabase.from('ksa_branch_staff_list').select('id', { count: 'exact', head: true }).eq('status', 'Active'),
        supabase.from('ksa_service_categories').select('id', { count: 'exact', head: true }).eq('status', 'Active'),
        supabase.from('ksa_activity_logs').select('id', { count: 'exact', head: true })
      ]);

      for (const result of [custRes, recRes, staffRes, catRes, actRes]) { if (result.error) throw result.error; }
      const customersData = custRes.data || [];

      return {
        customers: customersData.length,
        kafala: customersData.filter(d => d.service_type === 'Kafala Services').length,
        visa: customersData.filter(d => d.service_type === 'Visa Services').length,
        exit: customersData.filter(d => d.service_type === 'Exit Services').length,
        jawazat: customersData.filter(d => d.service_type === 'Jawazat Services').length,
        general: customersData.filter(d => d.service_type === 'General Services' || d.service_type === 'General').length,
        receipts: recRes.count || 0,
        staff: staffRes.count || 0,
        categories: catRes.count || 0,
        activities: actRes.count || 0,
      };

}

export default function KsaDashboardHome() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [counts, setCounts] = useState({
    customers: 0,
    kafala: 0,
    visa: 0,
    exit: 0,
    jawazat: 0,
    general: 0,
    receipts: 0,
    staff: 0,
    categories: 0,
    activities: 0,
  });

  const [loadError, setLoadError] = useState(false);
  const fetchCounts = async () => {
    try { setCounts(await readDashboardCounts()); setLoadError(false); }
    catch { setLoadError(true); }
    finally { setLoading(false); setRefreshing(false); }
  };
  useEffect(() => {
    let active = true;
    readDashboardCounts().then(value => { if(active) setCounts(value); })
      .catch(() => { if(active) setLoadError(true); })
      .finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchCounts();
  };

  // 🎨 প্রতিটি মেনুর কার্ড ইনফরমেশন
  const cards = [
    // 👥 Customer Portal
    { title: "Total Customers", count: counts.customers, icon: <Users size={36}/>, bg: "bg-teal-500", href: "/ksa/dashboard/customer-portal" },

    // 🏢 Kafala Services
    { title: "Kafala Services", count: counts.kafala, icon: <Building size={36}/>, bg: "bg-indigo-500", href: "/ksa/dashboard/kafala-services" },

    // 🛂 Visa Services
    { title: "Visa Services", count: counts.visa, icon: <ShieldCheck size={36}/>, bg: "bg-purple-500", href: "/ksa/dashboard/visa-services" },

    // ✈️ Exit Services
    { title: "Exit Services", count: counts.exit, icon: <Plane size={36}/>, bg: "bg-orange-500", href: "/ksa/dashboard/exit-services" },

    // 📄 Jawazat Services
    { title: "Jawazat Services", count: counts.jawazat, icon: <FileText size={36}/>, bg: "bg-blue-500", href: "/ksa/dashboard/jawazat-services" },

    // 🌐 General Services
    { title: "General Services", count: counts.general, icon: <Globe size={36}/>, bg: "bg-emerald-600", href: "/ksa/dashboard/general-services" },

    // 🧾 Finance: Money Receipts
    { title: "Money Receipts", count: counts.receipts, icon: <Receipt size={36}/>, bg: "bg-emerald-500", href: "/ksa/dashboard/money-receipts" },

    // 🧑‍💼 KSA Staff List
    { title: "KSA Staff List", count: counts.staff, icon: <UserCheck size={36}/>, bg: "bg-cyan-600", href: "/ksa/dashboard/staff-list" },

    // 🏷️ Service Categories
    { title: "Service Categories", count: counts.categories, icon: <Tags size={36}/>, bg: "bg-amber-500", href: "/ksa/dashboard/service-categories" },

    // 📊 Activity Reports
    { title: "Activity Reports", count: counts.activities, icon: <BarChart3 size={36}/>, bg: "bg-rose-500", href: "/ksa/dashboard/activity-reports" },
  ];

  return (
    <div className="animate-in fade-in duration-500 space-y-6 pb-16">

      {/* 🚀 Header & Live Sync */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-white p-5 rounded-2xl border border-line-gray-100 shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-ink-gray-900 uppercase tracking-tight">Overview Dashboard</h1>
          <p className="text-xs sm:text-sm text-ink-gray-500 mt-0.5">Live metrics across all KSA branch operations & services.</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-ink-emerald-700 bg-surface-emerald-50 border border-line-emerald-200 px-3.5 py-1.5 rounded-full">
            🇸🇦 KSA Branch Live
          </span>
          <button
            onClick={handleRefresh}
            className="p-2 bg-surface-gray-50 hover:bg-surface-gray-100 text-ink-gray-700 rounded-xl border border-line-gray-200 transition"
            title="Refresh Metrics"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""}/>
          </button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-ink-red-600">Unable to load branch metrics. Please refresh.</p>}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Loader2 className="animate-spin text-ink-emerald-600" size={40}/>
          <span className="text-xs font-bold text-ink-gray-600">Loading branch operations metrics...</span>
        </div>
      ) : (
        /* 📱 মোবাইলে ১টি, ট্যাবলেটে ২টি এবং 💻 ডেস্কটপে প্রতি রো-তে ৩টি করে কার্ড */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5 sm:gap-6">
          {cards.map((card, index) => (
            <Link href={card.href} key={index}>
              <div className={`${card.bg} text-white p-6 rounded-[2rem] shadow-xl hover:-translate-y-2 transition-transform duration-300 cursor-pointer relative overflow-hidden group min-h-[160px] flex flex-col justify-between`}>

                {/* ব্যাকগ্রাউন্ড বড় ওয়াটারমার্ক আইকন */}
                <div className="absolute -right-4 -top-4 opacity-20 group-hover:scale-125 transition-transform duration-500 pointer-events-none">
                  {card.icon}
                </div>

                <div>
                  <p className="text-xs font-black uppercase tracking-widest opacity-90 mb-2">{card.title}</p>
                  <h2 className="text-4xl sm:text-5xl font-black tracking-tight">{card.count}</h2>
                </div>

                <div className="mt-4 pt-2 border-t border-white/20 flex items-center justify-between text-xs print:text-[11px] font-bold opacity-80 group-hover:opacity-100 transition-opacity">
                  <span>View Details</span>
                  <span>→</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

    </div>
  );
}
