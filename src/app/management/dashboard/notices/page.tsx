// ফাইল পাথ: src/app/management/dashboard/notices/page.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Megaphone, Trash2, PlusCircle } from "lucide-react";

export default function NoticeBoardPage() {
  const[notices, setNotices] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    fetchNotices();
  },[]);

  const fetchNotices = async () => {
    const { data } = await supabase.from('notices').select('*').order('id', { ascending: false });
    if (data) setNotices(data);
  };

  const handlePostNotice = async (e: any) => {
    e.preventDefault();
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

  const handleDelete = async (id: number, noticeTitle: string) => {
    if(!confirm("Are you sure you want to delete this notice?")) return;
    
    await supabase.from('notices').delete().eq('id', id);
    await logActivity('DELETE', 'Notice Board', `Deleted notice: ${noticeTitle}`);
    fetchNotices();
  };

  // Only Admin and HR can access this page
  if (currentUser?.role === "Staff") {
    return <div className="p-10 text-center text-red-500 font-bold">⛔ Access Denied!</div>;
  }

  return (
    <div className="w-full flex flex-col min-h-screen bg-slate-50 pb-20 p-6">
        <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2 mb-6">
            <Megaphone className="text-blue-600" /> Manage Notices
        </h1>

        <div className="grid md:grid-cols-3 gap-6">
            {/* Add Notice Form */}
            <div className="md:col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 h-max">
                <h2 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><PlusCircle size={18}/> Post New Notice</h2>
                <form onSubmit={handlePostNotice} className="space-y-4">
                    <div>
                        <label className="text-xs font-bold text-slate-400 uppercase">Notice Title</label>
                        <input required value={title} onChange={(e)=>setTitle(e.target.value)} className="w-full border p-3 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 mt-1" placeholder="e.g. Server Maintenance" />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-slate-400 uppercase">Message</label>
                        <textarea required value={message} onChange={(e)=>setMessage(e.target.value)} rows={4} className="w-full border p-3 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 mt-1" placeholder="Write the details here..."></textarea>
                    </div>
                    <button disabled={loading} type="submit" className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition">
                        {loading ? "Posting..." : "Publish Notice"}
                    </button>
                </form>
            </div>

            {/* Notice List */}
            <div className="md:col-span-2 space-y-4">
                {notices.length === 0 ? (
                    <div className="bg-white p-10 text-center rounded-2xl border border-slate-200 text-slate-400 font-bold">No active notices found.</div>
                ) : (
                    notices.map(notice => (
                        <div key={notice.id} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex justify-between items-start">
                            <div>
                                <h3 className="font-bold text-lg text-slate-800">{notice.title}</h3>
                                <p className="text-slate-600 mt-1 text-sm whitespace-pre-wrap">{notice.message}</p>
                                <p className="text-[10px] font-bold text-slate-400 mt-3 uppercase tracking-wider">
                                    Posted by {notice.created_by} • {new Date(notice.created_at).toLocaleString()}
                                </p>
                            </div>
                            <button onClick={()=>handleDelete(notice.id, notice.title)} className="bg-red-50 text-red-500 p-2 rounded-lg hover:bg-red-500 hover:text-white transition">
                                <Trash2 size={18} />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    </div>
  );
}