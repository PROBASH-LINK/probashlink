"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";
import { Bike, Loader2, CheckCircle2, CreditCard, CheckSquare, Square, ClipboardCheck, Search, FileText, BellRing, Plus } from "lucide-react";

import RiderReports from "./RiderReports"; 

export default function RiderTasksPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<any[]>([]);
  
  const [pendingFitCards, setPendingFitCards] = useState<any[]>([]);
  const [visitLocation, setVisitLocation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [submittingIds, setSubmittingIds] = useState<number[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [isSettling, setIsSettling] = useState(false);

  const [activeTab, setActiveTab] = useState<"Pending" | "Settled">("Pending");
  const [searchTerm, setSearchTerm] = useState("");
  
  const fitCardReportRef = useRef<HTMLDivElement>(null);
  const [isSendingFitCardWA, setIsSendingFitCardWA] = useState(false);

  const [manualFitCardPp, setManualFitCardPp] = useState("");
  const [isAddingFitCard, setIsAddingFitCard] = useState(false);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    const session = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (!session?.username) return;

    const isMjalam = session.username?.toLowerCase() === 'mjalam' || session.name?.toLowerCase().includes('mjalam') || session.name?.toLowerCase().includes('jahangir');

    let query = supabase.from('rider_tasks').select('*').eq('country', selectedCountry).order('created_at', { ascending: false });

    if (session.role !== "Admin" && session.role !== "HR" && session.username !== "Shahin") {
        if (isMjalam) {
            query = query.in('staff_name', [session.name, 'Mjalam', 'MD JAHANGIR ALAM']);
        } else {
            query = query.eq('staff_name', session.name);
        }
    }

    const { data, error } = await query;
    if (!error && data) setTasks(data);
    setLoading(false);
  }, [selectedCountry]);

  // 🚀 Updated: Strict filtering to absolutely ensure NO 'UPDATED' passports show up
  const fetchPendingFitCards = useCallback(async () => {
      const { data } = await supabase.from('passport_list')
          .select('id, name, passport_no, tasheer_status, fit_card_status')
          .eq('country', selectedCountry);

      if (data) {
          const filtered = data.filter(p => 
              p.tasheer_status && 
              p.tasheer_status.startsWith('DONE') && 
              p.fit_card_status !== 'UPDATED' // 🔒 Hard JavaScript lock
          );
          setPendingFitCards(filtered);
      }
  }, [selectedCountry]);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchTasks();
        fetchPendingFitCards(); 
    } else {
        router.push("/management/login");
    }
  }, [fetchTasks, fetchPendingFitCards]);

  const handleSubmitVisit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!visitLocation || isSubmitting) return; 
      
      setIsSubmitting(true);
      try {
          const todayDate = new Date().toISOString().split('T')[0];
          const { data: existingVisit } = await supabase
              .from('rider_tasks')
              .select('id')
              .eq('task_type', 'Office Visit')
              .eq('description', `Visited: ${visitLocation}`)
              .eq('staff_name', currentUser.name)
              .gte('created_at', `${todayDate}T00:00:00Z`)
              .maybeSingle();

          if (existingVisit) {
              toast.error("You have already added this office visit today!");
              return;
          }

          const { error } = await supabase.from('rider_tasks').insert({
              staff_name: currentUser.name, 
              task_type: 'Office Visit',
              description: `Visited: ${visitLocation}`,
              amount: 500,
              status: 'Pending',
              country: selectedCountry
          });
          if (error) throw error;
          toast.success("Office Visit successfully added to Pending Tasks!");
          setVisitLocation("");
          fetchTasks();
      } catch (err: any) { toast.error("Failed to add trip."); } 
      finally { setIsSubmitting(false); }
  };

  const handleUpdateFitCard = async (passport: any) => {
      if (submittingIds.includes(passport.id)) return; 
      setSubmittingIds(prev => [...prev, passport.id]);
      
      try {
          const noteText = `Fit Card Updated for ${passport.name} (PP: ${passport.passport_no})`;

          const { data: existingTask } = await supabase
              .from('rider_tasks')
              .select('id')
              .eq('description', noteText)
              .maybeSingle();

          if (existingTask) {
              await supabase.from('passport_list').update({ fit_card_status: 'UPDATED' }).eq('id', passport.id);
              toast.error("This Fit Card reward has already been claimed!");
              fetchPendingFitCards(); 
              return;
          }

          const { error: ppError } = await supabase.from('passport_list').update({ fit_card_status: 'UPDATED' }).eq('id', passport.id);
          if (ppError) throw ppError;

          const { error: taskError } = await supabase.from('rider_tasks').insert({
              staff_name: currentUser.name, 
              task_type: 'Fit Card Update', 
              description: noteText,
              amount: 500,
              status: 'Pending',
              country: selectedCountry
          });
          if (taskError) throw taskError;

          toast.success("Fit Card Updated & 500৳ Claimed Successfully!");
          fetchTasks();
          fetchPendingFitCards(); 
      } catch (err: any) { toast.error("Failed to update Fit Card."); } 
      finally { setSubmittingIds(prev => prev.filter(id => id !== passport.id)); }
  };

  // 🚀 SECURE Admin Manual Add Fit Card Logic
  const handleAddManualFitCard = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!manualFitCardPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");

      setIsAddingFitCard(true);
      const ppNo = manualFitCardPp.trim().toUpperCase();

      try {
          // 🔒 Protection 1: Check if this passport was already claimed in Rider Tasks
          const { data: existingTask } = await supabase
              .from('rider_tasks')
              .select('id')
              .eq('task_type', 'Fit Card Update')
              .ilike('description', `%${ppNo}%`)
              .maybeSingle();

          if (existingTask) {
              toast.error("এই পাসপোর্টের বিল আগেই তোলা হয়েছে (Pending/Settled এ চেক করুন)!");
              setIsAddingFitCard(false);
              return;
          }

          const { data: ppData, error: ppError } = await supabase
              .from('passport_list')
              .select('id, name, fit_card_status, tasheer_status')
              .eq('passport_no', ppNo)
              .eq('country', selectedCountry)
              .maybeSingle();

          if (ppError) throw ppError;
          if (!ppData) {
              toast.error("এই পাসপোর্টটি ডাটাবেজে পাওয়া যায়নি!");
              setIsAddingFitCard(false);
              return;
          }

          // 🔒 Protection 2: Check if already UPDATED in Workflow
          if (ppData.fit_card_status === 'UPDATED') {
              toast.error("এই পাসপোর্টের ফিট কার্ড Workflow পেজে আগেই আপডেট করা হয়েছে!");
              setIsAddingFitCard(false);
              return;
          }

          let newTasheer = ppData.tasheer_status;
          if (!newTasheer || !newTasheer.startsWith('DONE')) {
              newTasheer = `DONE|${new Date().toISOString()}`;
          }

          const { error: updateError } = await supabase
              .from('passport_list')
              .update({
                  tasheer_status: newTasheer,
                  fit_card_status: 'NOT UPDATE' 
              })
              .eq('id', ppData.id);

          if (updateError) throw updateError;

          toast.success(`${ppData.name} কে Fit Card লিস্টে ম্যানুয়ালি অ্যাড করা হয়েছে!`);
          setManualFitCardPp("");
          fetchPendingFitCards();

      } catch (error: any) {
          toast.error("সার্ভার এরর!");
      } finally {
          setIsAddingFitCard(false);
      }
  };

  const toggleTaskSelection = (id: number) => {
      setSelectedTaskIds(prev => prev.includes(id) ? prev.filter(taskId => taskId !== id) : [...prev, id]);
  };

  const selectAllTasks = (staffTasks: any[]) => {
      const pendingIds = staffTasks.filter(t => t.status === 'Pending').map(t => t.id);
      setSelectedTaskIds(selectedTaskIds.length === pendingIds.length ? [] : pendingIds);
  };

  const handleSettleTasks = async (staffName: string) => {
      if (selectedTaskIds.length === 0) return toast.error("Please select at least one task to settle!");

      const selectedTasks = tasks.filter(t => selectedTaskIds.includes(t.id));
      const totalAmount = selectedTasks.reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
      const fitCardCount = selectedTasks.filter(t => t.task_type === 'Fit Card Update').length;
      const visitCount = selectedTasks.filter(t => t.task_type === 'Office Visit').length;

      const { value: paymentMethod, isConfirmed } = await Swal.fire({
          title: 'Settle Payment?',
          html: `<p class="mb-4">You are settling <b>${selectedTasks.length} tasks</b> for <b>${staffName}</b>.<br/><br/>Total Amount: <b class="text-xl text-emerald-600">${totalAmount} ৳</b></p>`,
          icon: 'question',
          input: 'radio',
          inputOptions: { 'ADVANCE_ADJUST': '📉 Adjust with Advance (অ্যাডভান্স থেকে কাটা হবে)', 'CASH': '💵 Pay Cash (ক্যাশ প্রদান করা হবে)' },
          inputValidator: (value) => { if (!value) return 'Please choose a payment method!'; },
          showCancelButton: true, confirmButtonColor: '#000', confirmButtonText: 'Confirm Settlement'
      });

      if (isConfirmed && paymentMethod) {
          setIsSettling(true);
          toast.loading("Processing Settlement...", { id: "settlement" });

          try {
              const { error: taskError } = await supabase.from('rider_tasks').update({ status: 'Settled', payment_method: paymentMethod }).in('id', selectedTaskIds);
              if (taskError) throw taskError;

              let paymentText = "ক্যাশ প্রদান করা হয়েছে";
              if (paymentMethod === 'ADVANCE_ADJUST') {
                  const { error: trxError } = await supabase.from('staff_transactions').insert({
                      staff_name: staffName, type: 'ADJUSTMENT', amount: totalAmount, note: `Adjusted for ${fitCardCount} Fit Cards & ${visitCount} Office Visits.`, country: selectedCountry
                  });
                  if (trxError) throw trxError;
                  paymentText = "আপনার অ্যাডভান্স থেকে সমন্বয় করা হয়েছে";
              }

              const { data: staffData } = await supabase.from('staff_list').select('phone').or(`name.eq."${staffName}",username.eq."${staffName}"`).maybeSingle();
              if (staffData?.phone) {
                  let cleanPhone = staffData.phone.replace(/\D/g, ''); 
                  if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

                  const waMessage = `🧾 *আজকের কাজের হিসাব (${staffName})*\n\n✅ ফিট কার্ড আপডেট: ${fitCardCount} টি (${fitCardCount * 500} ৳)\n🚲 অফিস ভিজিট: ${visitCount} টি (${visitCount * 500} ৳)\n\n💰 *মোট পাওনা: ${totalAmount} ৳*\n📌 *স্ট্যাটাস:* পেমেন্ট ক্লিয়ার। (${paymentText})\n\n🤝 ধন্যবাদ,\n🏢 AL ISLAH INT. (RL-1628)`;

                  const params = new URLSearchParams();
                  params.append('token', 'j4wmrhbthtv5m0w5'); 
                  params.append('to', "+" + cleanPhone);
                  params.append('body', waMessage);

                  await fetch(`https://api.ultramsg.com/instance165313/messages/chat`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString() }).catch(() => {});
              }

              toast.success("Tasks Settled & WhatsApp Receipt Sent!", { id: "settlement" });
              setSelectedTaskIds([]); fetchTasks();
          } catch (error) { toast.error("Failed to settle tasks!", { id: "settlement" }); } 
          finally { setIsSettling(false); }
      }
  };

  const handleDownloadPDF = () => {
      window.print();
      setTimeout(() => {
          toast.success("Please select 'Save as PDF' from the destination dropdown.", { duration: 4000 });
      }, 500);
  };

  const handleSendFitCardReminder = async () => {
      if (!fitCardReportRef.current || filteredFitCards.length === 0) return;
      
      setIsSendingFitCardWA(true);
      const toastId = toast.loading("Uploading and Sending WhatsApp Reminder...");

      try {
          const htmlToImage = await import('html-to-image');
          const dataUrl = await htmlToImage.toPng(fitCardReportRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
          const response = await fetch(dataUrl);
          const blob = await response.blob();
          
          const fileName = `fitcard_reminder_${Date.now()}.png`;
          const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });
          if (uploadError) throw new Error("Image Upload Failed");

          const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
          const imageUrl = publicUrlData.publicUrl;

          const { data: staffData } = await supabase.from('staff_list').select('phone').or('username.ilike.%mjalam%,name.ilike.%jahangir%').limit(1).maybeSingle();
          let targetPhone = "01901883422"; 
          if (staffData && staffData.phone) targetPhone = staffData.phone;

          let cleanPhone = targetPhone.replace(/\D/g, '');
          if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

          const caption = `🔔 *Fit Card Update Reminder*\n\n✅ এগুলোর মোফা সম্পূর্ণ হয়েছে।\n\n🙏 দয়া করে দ্রুত ফিটকার্ড আপডেট করুন।\n\n🏢 AL ISLAH INT. (RL-1628)`;

          const params = new URLSearchParams();
          params.append('token', 'j4wmrhbthtv5m0w5');
          params.append('to', "+" + cleanPhone);
          params.append('image', imageUrl);
          params.append('caption', caption);

          await fetch(`https://api.ultramsg.com/instance165313/messages/image`, {
              method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString()
          });

          toast.success("WhatsApp Reminder Sent to Mjalam!", { id: toastId });
      } catch (error) { toast.error("Failed to send WhatsApp Reminder!", { id: toastId }); } 
      finally { setIsSendingFitCardWA(false); }
  };

  const isAdmin = currentUser?.role === "Admin" || currentUser?.username === "Shahin" || currentUser?.role === "HR";

  const filteredTasks = useMemo(() => {
      if (!searchTerm) return tasks;
      const term = searchTerm.toLowerCase();
      return tasks.filter(t => t.staff_name?.toLowerCase().includes(term) || t.description?.toLowerCase().includes(term));
  }, [tasks, searchTerm]);

  const filteredFitCards = useMemo(() => {
      if (!searchTerm) return pendingFitCards;
      const term = searchTerm.toLowerCase();
      return pendingFitCards.filter(p => p.name?.toLowerCase().includes(term) || p.passport_no?.toLowerCase().includes(term));
  }, [pendingFitCards, searchTerm]);

  const staffGroups = filteredTasks.reduce((acc, task) => {
      if (!acc[task.staff_name]) acc[task.staff_name] = [];
      acc[task.staff_name].push(task);
      return acc;
  }, {} as Record<string, any[]>);

  const displayTasks = filteredTasks.filter(t => t.status === activeTab);
  const pendingFitCardValue = filteredFitCards.length * 500;

  if (loading && tasks.length === 0) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-blue-600" size={40}/></div>;

  return (
    <>
      {/* 🌟 1. ENTIRE APP WRAPPER (HIDDEN DURING PDF PRINT) */}
      <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans relative print:hidden">
        <Toaster position="top-center" />

        <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="w-full md:w-auto">
                  <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1 flex items-center gap-1"><Bike size={12}/> Tasks Management</p>
                  <h1 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                      Rider Settlement <span className="text-blue-600 text-lg">({selectedCountry})</span>
                  </h1>
              </div>
              
              <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                  <div className="relative w-full sm:w-56">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                          type="text" placeholder="Search tasks..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} 
                          className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 transition-all" 
                      />
                  </div>

                  <div className="flex bg-gray-100 p-1.5 rounded-xl w-full sm:w-auto">
                      <button onClick={() => setActiveTab('Pending')} className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === 'Pending' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>⏳ Pending</button>
                      <button onClick={() => setActiveTab('Settled')} className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === 'Settled' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>✅ Settled</button>
                  </div>
              </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto w-full px-4 space-y-8">
          
          {/* 🚀 1. Pending Fit Cards Section */}
          {activeTab === 'Pending' && (filteredFitCards.length > 0 || isAdmin) && (
              <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-purple-200">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
                      <h2 className="text-lg font-black text-gray-800 flex items-center gap-2"><ClipboardCheck className="text-purple-600"/> Pending Fit Card Updates</h2>
                      
                      {isAdmin && (
                          <form onSubmit={handleAddManualFitCard} className="flex gap-2 w-full md:w-auto bg-purple-50 p-2 rounded-xl border border-purple-100">
                              <input
                                  required
                                  type="text"
                                  placeholder="Add Manual PP..."
                                  value={manualFitCardPp}
                                  onChange={(e) => setManualFitCardPp(e.target.value)}
                                  className="w-full md:w-48 px-3 py-2 text-xs font-bold border border-purple-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-500 uppercase placeholder:normal-case"
                              />
                              <button
                                  disabled={isAddingFitCard}
                                  type="submit"
                                  className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md transition disabled:opacity-50 shrink-0 flex items-center gap-1.5"
                              >
                                  {isAddingFitCard ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add PP
                              </button>
                          </form>
                      )}
                  </div>
                  
                  {filteredFitCards.length > 0 ? (
                      <>
                          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 pb-6 border-b border-gray-100">
                              <div className="w-full md:w-auto">
                                  <p className="text-xs font-bold text-gray-500 mb-3">These passports have completed Tasheer. Please update their Fit Cards (500 ৳ reward).</p>
                                  
                                  <div className="flex flex-col sm:flex-row gap-2 w-full">
                                      <button 
                                          onClick={handleSendFitCardReminder} 
                                          disabled={isSendingFitCardWA}
                                          className="w-full sm:w-auto bg-green-500 hover:bg-green-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                                      >
                                          {isSendingFitCardWA ? <Loader2 size={14} className="animate-spin"/> : <BellRing size={14}/>} WA Reminder
                                      </button>
                                      
                                      <button 
                                          onClick={handleDownloadPDF} 
                                          disabled={filteredFitCards.length === 0} 
                                          className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                                      >
                                          <FileText size={14}/> Download PDF
                                      </button>
                                  </div>
                              </div>
                              
                              <div className="w-full md:w-auto bg-purple-50 border border-purple-200 px-5 py-3 rounded-xl text-center md:text-right shrink-0">
                                  <p className="text-[10px] font-black text-purple-600 uppercase tracking-widest mb-0.5">Total Pending Value</p>
                                  <p className="text-xl font-black text-purple-800 leading-none">{pendingFitCardValue.toLocaleString()} ৳ <span className="text-[11px] font-bold text-purple-500">({filteredFitCards.length} x 500)</span></p>
                              </div>
                          </div>
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {filteredFitCards.map(p => (
                                  <div key={p.id} className="bg-purple-50/50 border border-purple-100 p-4 rounded-xl flex justify-between items-center transition hover:shadow-md hover:border-purple-300 group">
                                      <div>
                                          <p className="font-black text-gray-800 uppercase text-sm truncate max-w-[150px]">{p.name}</p>
                                          <p className="font-mono text-[10px] font-bold text-purple-600 mt-0.5">🛂 {p.passport_no}</p>
                                      </div>
                                      <button 
                                          onClick={() => handleUpdateFitCard(p)}
                                          disabled={submittingIds.includes(p.id)}
                                          className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-lg font-black text-[10px] uppercase tracking-widest shadow-md transition active:scale-95 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                                      >
                                          {submittingIds.includes(p.id) ? <Loader2 size={12} className="animate-spin" /> : "Claim 500 ৳"}
                                      </button>
                                  </div>
                              ))}
                          </div>
                      </>
                  ) : (
                      <div className="text-center py-10 bg-purple-50 rounded-xl border border-purple-100 mt-4">
                          <p className="text-purple-600 font-bold uppercase tracking-widest text-sm">No Pending Fit Cards.</p>
                      </div>
                  )}
              </div>
          )}

          {!isAdmin && activeTab === 'Pending' && (
              <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-gray-200">
                  <h2 className="text-lg font-black text-gray-800 mb-2 flex items-center gap-2"><Bike className="text-blue-600"/> Add Office Visit</h2>
                  <p className="text-xs font-bold text-gray-500 mb-6">Select the office you visited today to add it to your daily tasks (500 ৳ per visit).</p>
                  
                  <form onSubmit={handleSubmitVisit} className="flex flex-col md:flex-row gap-4">
                      <select 
                          required
                          value={visitLocation} 
                          onChange={(e) => setVisitLocation(e.target.value)}
                          className="flex-1 border-2 border-gray-200 p-4 rounded-2xl outline-none focus:border-blue-500 bg-gray-50 font-bold text-gray-700"
                      >
                          <option value="">-- Select Visited Office --</option>
                          <option value="AL ISLAH INT & REZA VAI (BOTH)">AL ISLAH INT & REZA VAI (BOTH)</option>
                          <option value="AL ISLAH INT">AL ISLAH INT</option>
                          <option value="REZA VAI">REZA VAI</option>
                      </select>
                      <button 
                          type="submit" 
                          disabled={isSubmitting || !visitLocation}
                          className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                          {isSubmitting ? <Loader2 size={18} className="animate-spin"/> : <CheckCircle2 size={18}/>} Add Visit
                      </button>
                  </form>
              </div>
          )}

          {isAdmin ? (
              Object.keys(staffGroups).length === 0 ? (
                  <div className="text-center py-20 text-gray-400 font-bold uppercase tracking-widest text-sm bg-white rounded-3xl border border-dashed">No tasks found.</div>
              ) : (
                  Object.entries(staffGroups).map(([staffName, staffTasks]) => {
                      const currentTabTasks = staffTasks.filter(t => t.status === activeTab);
                      if (currentTabTasks.length === 0) return null;

                      const totalPendingAmount = currentTabTasks.filter(t => selectedTaskIds.includes(t.id)).reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);

                      return (
                          <div key={staffName} className="bg-white rounded-[2rem] shadow-sm border border-gray-200 overflow-hidden mb-8">
                              <div className="bg-slate-900 p-5 flex justify-between items-center text-white">
                                  <div>
                                      <h3 className="font-black text-xl uppercase tracking-wider">{staffName}</h3>
                                      <p className="text-[10px] text-gray-400 font-bold tracking-widest">{currentTabTasks.length} Tasks in {activeTab}</p>
                                  </div>
                                  {activeTab === 'Pending' && (
                                      <button onClick={() => selectAllTasks(staffTasks)} className="text-xs bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition">
                                          {selectedTaskIds.length > 0 && selectedTaskIds.length === currentTabTasks.length ? <CheckSquare size={16}/> : <Square size={16}/>} 
                                          Select All
                                      </button>
                                  )}
                              </div>

                              <div className="divide-y divide-gray-100">
                                  {currentTabTasks.map((t: any) => (
                                      <div key={t.id} onClick={() => activeTab === 'Pending' && toggleTaskSelection(t.id)} className={`p-5 flex justify-between items-center transition cursor-pointer ${activeTab === 'Pending' ? 'hover:bg-blue-50/50' : ''} ${selectedTaskIds.includes(t.id) ? 'bg-blue-50' : 'bg-white'}`}>
                                          <div className="flex items-center gap-4">
                                              {activeTab === 'Pending' && (
                                                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors shrink-0 ${selectedTaskIds.includes(t.id) ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                                                      {selectedTaskIds.includes(t.id) && <CheckSquare size={14} className="text-white"/>}
                                                  </div>
                                              )}
                                              <div>
                                                  <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded border inline-block mb-1 ${t.task_type === 'Fit Card Update' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                                                      {t.task_type}
                                                  </span>
                                                  <p className="font-bold text-gray-800 text-sm leading-snug">{t.description}</p>
                                                  <p className="text-[9px] text-gray-400 font-bold mt-1">{new Date(t.created_at).toLocaleString()}</p>
                                              </div>
                                          </div>
                                          <span className="font-black text-lg text-gray-900 shrink-0 ml-4">{t.amount} ৳</span>
                                      </div>
                                  ))}
                              </div>

                              {activeTab === 'Pending' && selectedTaskIds.length > 0 && (
                                  <div className="bg-orange-50 p-5 flex flex-col sm:flex-row justify-between items-center gap-4 border-t border-orange-100">
                                      <div className="text-center sm:text-left">
                                          <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest">Total Payable</p>
                                          <p className="text-2xl font-black text-orange-700">{totalPendingAmount} ৳</p>
                                      </div>
                                      <button 
                                          onClick={() => handleSettleTasks(staffName)} 
                                          disabled={isSettling}
                                          className="w-full sm:w-auto bg-slate-900 hover:bg-black text-white px-8 py-3.5 rounded-xl font-black uppercase tracking-widest transition flex items-center justify-center gap-2 shadow-lg"
                                      >
                                          {isSettling ? <Loader2 size={18} className="animate-spin"/> : <CreditCard size={18}/>} Settle & Send Receipt
                                      </button>
                                  </div>
                              )}
                          </div>
                      );
                  })
              )
          ) : (
              <div className="bg-white rounded-[2rem] shadow-sm border border-gray-200 overflow-hidden">
                  {displayTasks.length === 0 ? (
                      <div className="text-center py-16 text-gray-400 font-bold uppercase tracking-widest text-xs">No tasks found.</div>
                  ) : (
                      <div className="divide-y divide-gray-100">
                          {displayTasks.map(t => (
                              <div key={t.id} className="p-5 flex justify-between items-center hover:bg-gray-50 transition">
                                  <div>
                                      <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded border inline-block mb-1.5 ${t.status === 'Pending' ? 'bg-orange-100 text-orange-700 border-orange-200' : 'bg-emerald-100 text-emerald-700 border-emerald-200'}`}>
                                          {t.status}
                                      </span>
                                      <p className="font-bold text-gray-800 text-sm leading-snug">{t.description}</p>
                                      <div className="flex gap-2 mt-2">
                                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${t.task_type === 'Fit Card Update' ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 text-gray-500'}`}>
                                              {t.task_type}
                                          </span>
                                          <span className="text-[10px] font-bold text-gray-400">{new Date(t.created_at).toLocaleDateString()}</span>
                                      </div>
                                  </div>
                                  <div className="text-right shrink-0 ml-4">
                                      <span className="font-black text-lg text-gray-900">{t.amount} ৳</span>
                                      {t.payment_method && <p className="text-[9px] font-bold text-gray-400 mt-1 uppercase tracking-wider">Via: {t.payment_method.replace('_', ' ')}</p>}
                                  </div>
                              </div>
                          ))}
                      </div>
                  )}
              </div>
          )}
        </div>
      </div>

      <RiderReports 
          fitCardReportRef={fitCardReportRef} 
          filteredFitCards={filteredFitCards} 
          pendingFitCardValue={pendingFitCardValue} 
          selectedCountry={selectedCountry} 
          displayTasks={displayTasks}
          activeTab={activeTab}
      />
    </>
  );
}