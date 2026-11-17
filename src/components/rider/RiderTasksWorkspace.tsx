"use client";
import { sendOfficialNotification } from '@/lib/operations/notification-client';


import { escapeHtml } from "@/lib/security/html";
import { useState, useEffect, useMemo, useRef, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";
import { Bike, Loader2, CheckCircle2, CreditCard, CheckSquare, Square, ClipboardCheck, Search, FileText, BellRing, Plus } from "lucide-react";

import RiderReports from '@/app/management/dashboard/rider-tasks/RiderReports';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';

type RiderTask={id:number;staff_name:string;task_type:string;description:string;amount:string|number;status:string;created_at:string;payment_method:string};
type FitCard={id:number;name:string;passport_no:string;staff:string;country:string;tasheer_status:string;fit_card_status:string};
function taskRow(row:Record<string,unknown>):RiderTask{return {id:Number(row.id),staff_name:String(row.staff_name??''),task_type:String(row.task_type??''),description:String(row.description??''),amount:typeof row.amount==='number'||typeof row.amount==='string'?row.amount:0,status:String(row.status??''),created_at:String(row.created_at??''),payment_method:String(row.payment_method??'')};}
function fitCard(row:Record<string,unknown>):FitCard{return {id:Number(row.id),name:String(row.name??''),passport_no:String(row.passport_no??''),staff:String(row.staff??''),country:String(row.country??''),tasheer_status:String(row.tasheer_status??''),fit_card_status:String(row.fit_card_status??'')};}

export default function RiderTasksWorkspace({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const cached=useCachedDisplayUser();
  const currentUser=workspace?{name:'Miraj',username:'Miraj',role:'Admin'}:cached.user;
  const canRead=!!workspace||cached.ready&&!!cached.user?.username;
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

  const instance=useId();
  const tasksQuery=useQuery({queryKey:['rider-tasks',instance,selectedCountry,workspace?.company??null,!!workspace,currentUser?.username,currentUser?.role],enabled:canRead,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
    if(workspace)return (await workspace.load('rider_tasks')).map(taskRow);
    if(!currentUser?.username)throw Error('SIGN_IN_REQUIRED');
    const isMjalam=(currentUser?.name||'').toLowerCase().includes('mjalam')||(currentUser?.name||'').toLowerCase().includes('jahangir');
    let query=supabase.from('rider_tasks').select('*').eq('country',selectedCountry).order('created_at',{ascending:false});
    if(currentUser.role!=='Admin'&&currentUser.role!=='HR'&&currentUser.username!=='Shahin')query=isMjalam?query.in('staff_name',[currentUser?.name??'','Mjalam','MD JAHANGIR ALAM']):query.eq('staff_name',currentUser?.name??'');
    const {data,error}=await query.abortSignal(signal);if(error)throw error;return (data??[]).map(taskRow);
  }});
  const fitQuery=useQuery({queryKey:['rider-fit-cards',instance,selectedCountry,workspace?.company??null,!!workspace,currentUser?.username],enabled:canRead,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
    let rows:FitCard[];
    if(workspace)rows=(await workspace.load('passport_list')).map(fitCard);
    else{const {data,error}=await supabase.from('passport_list').select('id,name,passport_no,staff,country,tasheer_status,fit_card_status').eq('country',selectedCountry).abortSignal(signal);if(error)throw error;rows=(data??[]).map(fitCard);}
    return rows.filter(row=>row.country===selectedCountry&&row.tasheer_status.startsWith('DONE')&&row.fit_card_status!=='UPDATED');
  }});
  const tasks=useMemo(()=>tasksQuery.data??[],[tasksQuery.data]),pendingFitCards=useMemo(()=>fitQuery.data??[],[fitQuery.data]);
  const loading=tasksQuery.isFetching,loadError=tasksQuery.isError||fitQuery.isError?'Could not load rider tasks or fit-card records. Please retry.':'';
  const fetchTasks=()=>tasksQuery.refetch(),fetchPendingFitCards=()=>fitQuery.refetch();
  useEffect(()=>{if(!workspace&&cached.ready&&!cached.user?.username)router.push('/management/login');},[workspace,cached.ready,cached.user?.username,router]);

  const handleSubmitVisit = async (e: React.FormEvent) => {
      if(workspace?.readOnly){e.preventDefault();return;}
      e.preventDefault();
      if (!visitLocation || isSubmitting || !currentUser) return;

      setIsSubmitting(true);
      try {
          const { error } = await supabase.from('rider_tasks').insert({
              staff_name: currentUser?.name??'',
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
      } catch { toast.error("Failed to add trip."); }
      finally { setIsSubmitting(false); }
  };

  const handleUpdateFitCard = async (passport: FitCard) => {
      if(workspace?.readOnly)return;
      if (submittingIds.includes(passport.id)) return;
      setSubmittingIds(prev => [...prev, passport.id]);

      try {
          const noteText = `Fit Card Updated for ${passport.name} (PP: ${passport.passport_no})`;

          const { data: existingTask } = await supabase
              .from('rider_tasks')
              .select('id')
              .eq('task_type', 'Fit Card Update')
              .ilike('description', `%${passport.passport_no}%`)
              .maybeSingle();

          if (existingTask) {
              await supabase.from('passport_list').update({ fit_card_status: 'UPDATED' }).eq('id', passport.id);
              toast.error("এই পাসপোর্টের বিল আগেই তোলা হয়েছে!");
              fetchPendingFitCards();
              return;
          }

          const { error: ppError } = await supabase.from('passport_list').update({ fit_card_status: 'UPDATED' }).eq('id', passport.id);
          if (ppError) throw ppError;

          const { error: taskError } = await supabase.from('rider_tasks').insert({
              staff_name: currentUser?.name??'',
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
      } catch { toast.error("Failed to update Fit Card."); }
      finally { setSubmittingIds(prev => prev.filter(id => id !== passport.id)); }
  };

  const handleAddManualFitCard = async (e: React.FormEvent) => {
      if(workspace?.readOnly){e.preventDefault();return;}
      e.preventDefault();
      if (!manualFitCardPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");

      setIsAddingFitCard(true);
      const ppNo = manualFitCardPp.trim().toUpperCase();

      try {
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

      } catch {
          toast.error("সার্ভার এরর!");
      } finally {
          setIsAddingFitCard(false);
      }
  };

  const toggleTaskSelection = (id: number) => {
      setSelectedTaskIds(prev => prev.includes(id) ? prev.filter(taskId => taskId !== id) : [...prev, id]);
  };

  const selectAllTasks = (staffTasks: RiderTask[]) => {
      const pendingIds = staffTasks.filter(t => t.status === 'Pending').map(t => t.id);
      setSelectedTaskIds(selectedTaskIds.length === pendingIds.length ? [] : pendingIds);
  };

  const handleSettleTasks = async (staffName: string) => {
      if(workspace?.readOnly)return;
      if (selectedTaskIds.length === 0) return toast.error("Please select at least one task to settle!");

      const selectedTasks = tasks.filter(t => selectedTaskIds.includes(t.id));
      const totalAmount = selectedTasks.reduce((sum, t) => sum + parseFloat(String(t.amount || 0)), 0);
      const fitCardCount = selectedTasks.filter(t => t.task_type === 'Fit Card Update').length;
      const visitCount = selectedTasks.filter(t => t.task_type === 'Office Visit').length;

      const { value: paymentMethod, isConfirmed } = await Swal.fire({
          title: 'Settle Payment?',
          html: `<p class="mb-4">You are settling <b>${escapeHtml(selectedTasks.length)} tasks</b> for <b>${escapeHtml(staffName)}</b>.<br/><br/>Total Amount: <b class="text-xl text-ink-emerald-600">${escapeHtml(totalAmount)} ৳</b></p>`,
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
                  void 0 /* Provider credentials belong only in server configuration. */;
                  params.append('to', "+" + cleanPhone);
                  params.append('body', waMessage);

                  await sendOfficialNotification(params, 'workflow').catch(() => toast.error('হিসাব সংরক্ষিত; WhatsApp notification queue-তে যোগ হয়নি।'));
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
      if(workspace?.readOnly)return;
      if (!fitCardReportRef.current || filteredFitCards.length === 0) return;

      setIsSendingFitCardWA(true);
      const toastId = toast.loading("Uploading and Sending WhatsApp Reminder...");

      try {
          const htmlToImage = await import('html-to-image');
          const dataUrl = await htmlToImage.toPng(fitCardReportRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
          const imageUrl = dataUrl;

          const { data: staffData } = await supabase.from('staff_list').select('phone').or('username.ilike.%mjalam%,name.ilike.%jahangir%').limit(1).maybeSingle();
          let targetPhone = "01901883422";
          if (staffData && staffData.phone) targetPhone = staffData.phone;

          let cleanPhone = targetPhone.replace(/\D/g, '');
          if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

          const caption = `🔔 *Fit Card Update Reminder*\n\n✅ এগুলোর মোফা সম্পূর্ণ হয়েছে।\n\n🙏 দয়া করে দ্রুত ফিটকার্ড আপডেট করুন।\n\n🏢 AL ISLAH INT. (RL-1628)`;

          const params = new URLSearchParams();
          void 0 /* Provider credentials belong only in server configuration. */;
          params.append('to', "+" + cleanPhone);
          params.append('image', imageUrl);
          params.append('caption', caption);

          await sendOfficialNotification(params, 'workflow');

          toast.success("WhatsApp reminder queued for Mjalam.", { id: toastId });
      } catch (error) { toast.error("Failed to send WhatsApp Reminder!", { id: toastId }); }
      finally { setIsSendingFitCardWA(false); }
  };

  const isAdmin = currentUser?.role === "Admin" || false /* username exceptions removed */ || currentUser?.role === "HR";

  const filteredTasks = useMemo(() => {
      if (!searchTerm) return tasks;
      const term = searchTerm.toLowerCase();
      return tasks.filter(t => t.staff_name?.toLowerCase().includes(term) || t.description?.toLowerCase().includes(term));
  }, [tasks, searchTerm]);

  const filteredFitCards=searchTerm?pendingFitCards.filter(passport=>passport.name.toLowerCase().includes(searchTerm.toLowerCase())||passport.passport_no.toLowerCase().includes(searchTerm.toLowerCase())):pendingFitCards;

  const staffGroups = filteredTasks.reduce<Record<string, (typeof tasks)[number][]>>((acc, task) => {
      if (!acc[task.staff_name]) acc[task.staff_name] = [];
      acc[task.staff_name].push(task);
      return acc;
  }, {} as Record<string, RiderTask[]>);

  const displayTasks=filteredTasks.filter(task=>task.status===activeTab);
  const pendingFitCardValue = filteredFitCards.length * 500;

  if(loadError)return <div role="alert"><p>{loadError}</p><button onClick={()=>{void fetchTasks();void fetchPendingFitCards();}}>Retry</button></div>;
  if (loading && tasks.length === 0) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-ink-blue-600" size={40}/></div>;

  return (
    <>
      <div className="w-full min-h-screen bg-surface-gray-50 pb-20 font-sans relative print:hidden">
        <Toaster position="top-center" />

        <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="w-full md:w-auto">
                  <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-bold tracking-widest mb-1 flex items-center gap-1"><Bike size={12}/> Tasks Management</p>
                  <h1 className="text-2xl font-black text-ink-gray-800 flex items-center gap-2">
                      Rider Settlement <span className="text-ink-blue-700 text-lg">({selectedCountry})</span>
                  </h1>
              </div>

              <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                  <div className="relative w-full sm:w-56">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                      <input
                          type="text" placeholder="Search tasks..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
                          className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-line-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-surface-gray-50 transition-all"
                      />
                  </div>

                  <div className="flex bg-surface-gray-100 p-1.5 rounded-xl w-full sm:w-auto">
                      <button onClick={() => setActiveTab('Pending')} className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === 'Pending' ? 'bg-surface-white text-ink-orange-600 shadow-sm' : 'text-ink-gray-500 hover:text-ink-gray-800'}`}>⏳ Pending</button>
                      <button onClick={() => setActiveTab('Settled')} className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === 'Settled' ? 'bg-surface-white text-ink-emerald-600 shadow-sm' : 'text-ink-gray-500 hover:text-ink-gray-800'}`}>✅ Settled</button>
                  </div>
              </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto w-full px-4 space-y-8">

          {activeTab === 'Pending' && (filteredFitCards.length > 0 || isAdmin) && (
              <div className="bg-surface-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-line-purple-200">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
                      <h2 className="text-lg font-black text-ink-gray-800 flex items-center gap-2"><ClipboardCheck className="text-ink-purple-700"/> Pending Fit Card Updates</h2>

                      {isAdmin && (
                          <form onSubmit={handleAddManualFitCard} className="flex gap-2 w-full md:w-auto bg-surface-purple-50 p-2 rounded-xl border border-line-purple-100">
                              <input
                                  required
                                  type="text"
                                  placeholder="Add Manual PP..."
                                  value={manualFitCardPp}
                                  onChange={(e) => setManualFitCardPp(e.target.value)}
                                  className="w-full md:w-48 px-3 py-2 text-xs font-bold border border-line-purple-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-500 uppercase placeholder:normal-case"
                              />
                              <button
                                  disabled={Boolean(workspace?.readOnly)||isAddingFitCard}
                                  type="submit"
                                  className="bg-action-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md transition disabled:opacity-50 shrink-0 flex items-center gap-1.5"
                              >
                                  {isAddingFitCard ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add PP
                              </button>
                          </form>
                      )}
                  </div>

                  {filteredFitCards.length > 0 ? (
                      <>
                          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 pb-6 border-b border-line-gray-100">
                              <div className="w-full md:w-auto">
                                  <p className="text-xs font-bold text-ink-gray-500 mb-3">These passports have completed Tasheer. Please update their Fit Cards (500 ৳ reward).</p>

                                  <div className="flex flex-col sm:flex-row gap-2 w-full">
                                      <button
                                          onClick={handleSendFitCardReminder}
                                          disabled={Boolean(workspace?.readOnly)||isSendingFitCardWA}
                                          className="w-full sm:w-auto bg-action-green-500 hover:bg-action-green-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                                      >
                                          {isSendingFitCardWA ? <Loader2 size={14} className="animate-spin"/> : <BellRing size={14}/>} WA Reminder
                                      </button>

                                      <button
                                          onClick={handleDownloadPDF}
                                          disabled={filteredFitCards.length === 0}
                                          className="w-full sm:w-auto bg-action-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                                      >
                                          <FileText size={14}/> Download PDF
                                      </button>
                                  </div>
                              </div>

                              <div className="w-full md:w-auto bg-surface-purple-50 border border-line-purple-200 px-5 py-3 rounded-xl text-center md:text-right shrink-0">
                                  <p className="text-xs print:text-[10px] font-black text-ink-purple-700 uppercase tracking-widest mb-0.5">Total Pending Value</p>
                                  <p className="text-xl font-black text-ink-purple-800 leading-none">{pendingFitCardValue.toLocaleString()} ৳ <span className="text-xs print:text-[11px] font-bold text-ink-purple-700">({filteredFitCards.length} x 500)</span></p>
                              </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {filteredFitCards.map(p => (
                                  <div key={p.id} className="bg-surface-purple-50/50 border border-line-purple-100 p-4 rounded-xl flex justify-between items-center transition hover:shadow-md hover:border-line-purple-300 group">
                                      <div>
                                          <p className="font-black text-ink-gray-800 uppercase text-sm truncate max-w-[150px]">{p.name}</p>
                                          <p className="font-mono text-xs print:text-[10px] font-bold text-ink-purple-700 mt-0.5">🛂 {p.passport_no} <span className="text-ink-gray-500 ml-1">| 👤 {p.staff || 'N/A'}</span></p>
                                      </div>
                                      <button
                                          onClick={() => handleUpdateFitCard(p)}
                                          disabled={Boolean(workspace?.readOnly)||submittingIds.includes(p.id)}
                                          className="bg-action-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-lg font-black text-xs print:text-[10px] uppercase tracking-widest shadow-md transition active:scale-95 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                                      >
                                          {submittingIds.includes(p.id) ? <Loader2 size={12} className="animate-spin" /> : "Claim 500 ৳"}
                                      </button>
                                  </div>
                              ))}
                          </div>
                      </>
                  ) : (
                      <div className="text-center py-10 bg-surface-purple-50 rounded-xl border border-line-purple-100 mt-4">
                          <p className="text-ink-purple-700 font-bold uppercase tracking-widest text-sm">No Pending Fit Cards.</p>
                      </div>
                  )}
              </div>
          )}

          {!isAdmin && activeTab === 'Pending' && (
              <div className="bg-surface-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-line-gray-200">
                  <h2 className="text-lg font-black text-ink-gray-800 mb-2 flex items-center gap-2"><Bike className="text-ink-blue-700"/> Add Office Visit</h2>
                  <p className="text-xs font-bold text-ink-gray-500 mb-6">Select the office you visited today to add it to your daily tasks (500 ৳ per visit).</p>

                  <form onSubmit={handleSubmitVisit} className="flex flex-col md:flex-row gap-4">
                      <select
                          required
                          value={visitLocation}
                          onChange={(e) => setVisitLocation(e.target.value)}
                          className="flex-1 border-2 border-line-gray-200 p-4 rounded-2xl outline-none focus:border-blue-500 bg-surface-gray-50 font-bold text-ink-gray-700"
                      >
                          <option value="">-- Select Visited Office --</option>
                          {!workspace&&<option value="AL ISLAH INT & REZA VAI (BOTH)">AL ISLAH INT & REZA VAI (BOTH)</option>}
                          <option value={workspace?.name??'AL ISLAH INT'}>{workspace?.name??'AL ISLAH INT'}</option>
                          <option value="REZA VAI">REZA VAI</option>
                      </select>
                      <button
                          type="submit"
                          disabled={Boolean(workspace?.readOnly)||isSubmitting || !visitLocation}
                          className="bg-action-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                          {isSubmitting ? <Loader2 size={18} className="animate-spin"/> : <CheckCircle2 size={18}/>} Add Visit
                      </button>
                  </form>
              </div>
          )}

          {isAdmin ? (
              Object.keys(staffGroups).length === 0 ? (
                  <div className="text-center py-20 text-ink-gray-600 font-bold uppercase tracking-widest text-sm bg-surface-white rounded-3xl border border-dashed">No tasks found.</div>
              ) : (
                  Object.entries(staffGroups).map(([staffName, staffTasks]) => {
                      const currentTabTasks = staffTasks.filter(t => t.status === activeTab);
                      if (currentTabTasks.length === 0) return null;

                      const totalPendingAmount = currentTabTasks.filter(t => selectedTaskIds.includes(t.id)).reduce((sum, t) => sum + parseFloat(String(t.amount || 0)), 0);

                      return (
                          <div key={staffName} className="bg-surface-white rounded-[2rem] shadow-sm border border-line-gray-200 overflow-hidden mb-8">
                              <div className="bg-slate-900 p-5 flex justify-between items-center text-white">
                                  <div>
                                      <h3 className="font-black text-xl uppercase tracking-wider">{staffName}</h3>
                                      <p className="text-xs print:text-[10px] text-ink-gray-400 font-bold tracking-widest">{currentTabTasks.length} Tasks in {activeTab}</p>
                                  </div>
                                  {activeTab === 'Pending' && (
                                      <button onClick={() => selectAllTasks(staffTasks)} className="text-xs bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition">
                                          {selectedTaskIds.length > 0 && selectedTaskIds.length === currentTabTasks.length ? <CheckSquare size={16}/> : <Square size={16}/>}
                                          Select All
                                      </button>
                                  )}
                              </div>

                              <div className="divide-y divide-line-gray-100">
                                  {currentTabTasks.map((t) => (
                                      <div key={t.id} onClick={() => activeTab === 'Pending' && toggleTaskSelection(t.id)} className={`p-5 flex justify-between items-center transition cursor-pointer ${activeTab === 'Pending' ? 'hover:bg-surface-blue-50/50' : ''} ${selectedTaskIds.includes(t.id) ? 'bg-surface-blue-50' : 'bg-surface-white'}`}>
                                          <div className="flex items-center gap-4">
                                              {activeTab === 'Pending' && (
                                                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors shrink-0 ${selectedTaskIds.includes(t.id) ? 'bg-blue-600 border-blue-600' : 'border-line-gray-300'}`}>
                                                      {selectedTaskIds.includes(t.id) && <CheckSquare size={14} className="text-white"/>}
                                                  </div>
                                              )}
                                              <div>
                                                  <span className={`text-xs print:text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded border inline-block mb-1 ${t.task_type === 'Fit Card Update' ? 'bg-surface-purple-100 text-ink-purple-700 border-line-purple-200' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200'}`}>
                                                      {t.task_type}
                                                  </span>
                                                  <p className="font-bold text-ink-gray-800 text-sm leading-snug">{t.description}</p>
                                                  <p className="text-xs print:text-[9px] text-ink-gray-600 font-bold mt-1">{new Date(t.created_at).toLocaleString()}</p>
                                              </div>
                                          </div>
                                          <span className="font-black text-lg text-ink-gray-900 shrink-0 ml-4">{t.amount} ৳</span>
                                      </div>
                                  ))}
                              </div>

                              {activeTab === 'Pending' && selectedTaskIds.length > 0 && (
                                  <div className="bg-surface-orange-50 p-5 flex flex-col sm:flex-row justify-between items-center gap-4 border-t border-line-orange-100">
                                      <div className="text-center sm:text-left">
                                          <p className="text-xs print:text-[10px] font-black text-ink-orange-700 uppercase tracking-widest">Total Payable</p>
                                          <p className="text-2xl font-black text-ink-orange-700">{totalPendingAmount} ৳</p>
                                      </div>
                                      <button
                                          onClick={() => handleSettleTasks(staffName)}
                                          disabled={Boolean(workspace?.readOnly)||isSettling}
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
              <div className="bg-surface-white rounded-[2rem] shadow-sm border border-line-gray-200 overflow-hidden">
                  {displayTasks.length === 0 ? (
                      <div className="text-center py-16 text-ink-gray-600 font-bold uppercase tracking-widest text-xs">No tasks found.</div>
                  ) : (
                      <div className="divide-y divide-line-gray-100">
                          {displayTasks.map(t => (
                              <div key={t.id} className="p-5 flex justify-between items-center hover:bg-surface-gray-50 transition">
                                  <div>
                                      <span className={`text-xs print:text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded border inline-block mb-1.5 ${t.status === 'Pending' ? 'bg-surface-orange-100 text-ink-orange-700 border-line-orange-200' : 'bg-surface-emerald-100 text-ink-emerald-700 border-line-emerald-200'}`}>
                                          {t.status}
                                      </span>
                                      <p className="font-bold text-ink-gray-800 text-sm leading-snug">{t.description}</p>
                                      <div className="flex gap-2 mt-2">
                                          <span className={`text-xs print:text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${t.task_type === 'Fit Card Update' ? 'bg-surface-purple-50 text-ink-purple-600' : 'bg-surface-gray-100 text-ink-gray-500'}`}>
                                              {t.task_type}
                                          </span>
                                          <span className="text-xs print:text-[10px] font-bold text-ink-gray-600">{new Date(t.created_at).toLocaleDateString()}</span>
                                      </div>
                                  </div>
                                  <div className="text-right shrink-0 ml-4">
                                      <span className="font-black text-lg text-ink-gray-900">{t.amount} ৳</span>
                                      {t.payment_method && <p className="text-xs print:text-[9px] font-bold text-ink-gray-600 mt-1 uppercase tracking-wider">Via: {t.payment_method.replace('_', ' ')}</p>}
                                  </div>
                              </div>
                          ))}
                      </div>
                  )}
              </div>
          )}
        </div>
      </div>

      <RiderReports brand={workspace?.name} license={workspace?'RL-1439':undefined}
          fitCardReportRef={fitCardReportRef}
          filteredFitCards={filteredFitCards}
          pendingFitCardValue={pendingFitCardValue}
          selectedCountry={selectedCountry}
      />
    </>
  );
}
