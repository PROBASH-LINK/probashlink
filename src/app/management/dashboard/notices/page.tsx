// ফাইল পাথ: src/app/management/dashboard/notices/page.tsx
"use client";

import { useState, useEffect, type FormEvent } from "react";
import { loadVerifiedProfile } from '@/lib/security/browser-session';
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Megaphone, PlusCircle } from "lucide-react";

export default function NoticeBoardPage() {
  const[notices, setNotices] = useState<{id:number;title:string;message:string;created_by:string;created_at:string}[]>([]);
  const [currentUser, setCurrentUser] = useState<{name?:string;role?:string}|null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchNotices = async () => {
    const { data } = await supabase.from('notices').select('*').order('id', { ascending: false });
    if (data) setNotices(data);
  };

  useEffect(() => {
    const controller = new AbortController();
    loadVerifiedProfile('management', {signal: controller.signal}).then(async user => {
      if (controller.signal.aborted) return;
      setCurrentUser(user);
      const {data} = await supabase.from('notices').select('*').order('id', {ascending: false}).abortSignal(controller.signal);
      if (!controller.signal.aborted && data) setNotices(data);
    }).catch(() => { if (!controller.signal.aborted) setCurrentUser(null); });
    return () => controller.abort();
  }, []);

  const handlePostNotice = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentUser || !["Admin", "HR"].includes(currentUser.role || "")) return;
    setLoading(true);
    const { error } = await supabase.from('notices').insert([{
        title,
        message,
        created_by: currentUser.name || "Admin"
    }]);

    if (!error) {
        await logActivity('ADD', 'Notice Board', `Posted a new notice: ${title}`);
        setTitle("");
        setMessage("");
        fetchNotices();
    }
    setLoading(false);
  };



  // Only Admin and HR can access this page
  if (!currentUser || !["Admin", "HR"].includes(currentUser.role || "")) {
    return <div className="p-10 text-center text-ink-red-500 font-bold">⛔ Access Denied!</div>;
  }

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-slate-50 pb-20 p-6">
        <h1 className="text-2xl font-black text-ink-slate-800 flex items-center gap-2 mb-6">
            <Megaphone className="text-ink-blue-700" /> Manage Notices
        </h1>

        <div className="grid md:grid-cols-3 gap-6">
            {/* Add Notice Form */}
            <div className="md:col-span-1 bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-200 h-max">
                <h2 className="font-bold text-ink-slate-700 mb-4 flex items-center gap-2"><PlusCircle size={18}/> Post New Notice</h2>
                <form onSubmit={handlePostNotice} className="space-y-4">
                    <div>
                        <label className="text-xs font-bold text-ink-slate-600 uppercase">Notice Title</label>
                        <input required value={title} onChange={(e)=>setTitle(e.target.value)} className="w-full border p-3 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 mt-1" placeholder="e.g. Server Maintenance" />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-ink-slate-600 uppercase">Message</label>
                        <textarea required value={message} onChange={(e)=>setMessage(e.target.value)} rows={4} className="w-full border p-3 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 mt-1" placeholder="Write the details here..."></textarea>
                    </div>
                    <button disabled={loading} type="submit" className="w-full bg-action-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition">
                        {loading ? "Posting..." : "Publish Notice"}
                    </button>
                </form>
            </div>

            {/* Notice List */}
            <div className="md:col-span-2 space-y-4">
                {notices.length === 0 ? (
                    <div className="bg-surface-white p-10 text-center rounded-2xl border border-line-slate-200 text-ink-slate-600 font-bold">No active notices found.</div>
                ) : (
                    notices.map(notice => (
                        <div key={notice.id} className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-slate-200 flex justify-between items-start">
                            <div>
                                <h3 className="font-bold text-lg text-ink-slate-800">{notice.title}</h3>
                                <p className="text-ink-slate-600 mt-1 text-sm whitespace-pre-wrap">{notice.message}</p>
                                <p className="text-xs print:text-[10px] font-bold text-ink-slate-600 mt-3 uppercase tracking-wider">
                                    Posted by {notice.created_by} • {new Date(notice.created_at).toLocaleString()}
                                </p>
                            </div>

                        </div>
                    ))
                )}
            </div>
        </div>
    </div>
  );
}
