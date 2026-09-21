"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { 
  Send, Search, Bot, User, Phone, Check, 
  CheckCheck, BotOff, Loader2, Sparkles, MessageSquarePlus, RefreshCw
} from "lucide-react";

export default function WhatsAppLiveInbox() {
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConv, setActiveConv] = useState<any | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState("");
  const [isNewChatModal, setIsNewChatModal] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("currentUser");
    if (userStr) setCurrentUser(JSON.parse(userStr));
    fetchConversations();

    // ⚡ ১. সমস্ত নতুন কনভারসেশনের লাইভ লিসেনার
    const convChannel = supabase
      .channel("realtime-conversations-list")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_conversations" },
        () => {
          fetchConversations(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(convChannel);
    };
  }, []);

  const fetchConversations = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    const { data } = await supabase
      .from("whatsapp_conversations")
      .select("*")
      .order("last_message_at", { ascending: false });

    if (data) {
      setConversations(data);
      if (!activeConv && data.length > 0) {
        setActiveConv(data[0]);
      } else if (activeConv) {
        const updatedCurrent = data.find((c) => c.phone_number === activeConv.phone_number);
        if (updatedCurrent) setActiveConv(updatedCurrent);
      }
    }
    if (showLoading) setLoading(false);
  };

  // ⚡ ২. নির্দিষ্ট চ্যাটের লাইভ মেসেজ লিসেনার
  useEffect(() => {
    if (!activeConv?.id) {
      setMessages([]);
      return;
    }

    const fetchMessages = async () => {
      const { data } = await supabase
        .from("whatsapp_messages")
        .select("*")
        .eq("conversation_id", activeConv.id)
        .order("created_at", { ascending: true });

      if (data) setMessages(data);
    };

    fetchMessages();

    const msgChannel = supabase
      .channel(`chat-realtime-${activeConv.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "whatsapp_messages", filter: `conversation_id=eq.${activeConv.id}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new]);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "whatsapp_messages", filter: `conversation_id=eq.${activeConv.id}` },
        (payload) => {
          setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? payload.new : m)));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(msgChannel);
    };
  }, [activeConv?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !activeConv || sending) return;

    const text = inputText.trim();
    setInputText("");
    setSending(true);

    try {
      const res = await fetch("/api/whatsapp-official/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: activeConv.id,
          phone_number: activeConv.phone_number,
          message_text: text,
          sender_name: currentUser?.name || "Staff"
        })
      });

      const data = await res.json();
      if (!data.success) {
        toast.error(`Send Error: ${data.error}`);
      } else {
        fetchConversations(false);
      }
    } catch {
      toast.error("Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const toggleAISwitch = async (convId: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;
    const { error } = await supabase
      .from("whatsapp_conversations")
      .update({ is_ai_active: newStatus })
      .eq("id", convId);

    if (!error) {
      setActiveConv((prev: any) => ({ ...prev, is_ai_active: newStatus }));
      setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, is_ai_active: newStatus } : c)));
      toast.success(newStatus ? "🤖 AI Agent Active" : "👤 Human Mode (AI Paused)");
    }
  };

  const handleStartNewChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatPhone.trim()) return;
    let clean = newChatPhone.replace(/\D/g, "");
    if (clean.startsWith("01")) clean = "88" + clean;

    const existing = conversations.find((c) => c.phone_number === clean);
    if (existing) {
      setActiveConv(existing);
    } else {
      setActiveConv({
        id: null,
        phone_number: clean,
        contact_name: clean,
        is_ai_active: false,
        last_message: ""
      });
    }
    setIsNewChatModal(false);
    setNewChatPhone("");
  };

  const filteredConversations = conversations.filter(
    (c) =>
      c.contact_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone_number?.includes(searchTerm) ||
      c.last_message?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full h-[calc(100vh-6rem)] bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden flex font-sans">
      <Toaster position="top-center" />

      {/* বাম পাশ: কন্টাক্ট লিস্ট */}
      <div className="w-full md:w-80 lg:w-96 border-r border-slate-200 flex flex-col bg-slate-50">
        <div className="p-4 border-b border-slate-200 bg-white space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="font-black text-slate-800 text-lg flex items-center gap-2">
              <span className="text-[#25D366]">💬</span> Official WhatsApp
            </h2>
            <div className="flex gap-1.5">
              <button
                onClick={() => fetchConversations(true)}
                className="p-2 hover:bg-slate-100 rounded-xl transition text-slate-500 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              </button>
              <button
                onClick={() => setIsNewChatModal(true)}
                className="p-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition cursor-pointer shadow-sm"
                title="Message New Number"
              >
                <MessageSquarePlus size={16} />
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search contact or mobile..."
              className="w-full pl-9 pr-4 py-2 bg-slate-100 border border-transparent rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-emerald-500 transition"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
          {loading ? (
            <div className="p-10 text-center text-slate-400 font-bold text-xs flex flex-col items-center gap-2">
              <Loader2 className="animate-spin text-emerald-600" size={24} />
              Loading conversations...
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs font-bold">
              No conversations found.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = activeConv?.phone_number === conv.phone_number;

              return (
                <div
                  key={conv.id || conv.phone_number}
                  onClick={() => setActiveConv(conv)}
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition ${
                    isSelected ? "bg-emerald-50 border-l-4 border-emerald-600" : "hover:bg-white"
                  }`}
                >
                  <div className="w-11 h-11 rounded-full bg-slate-200 flex items-center justify-center font-black text-slate-700 uppercase shrink-0 border border-white shadow-xs">
                    {conv.contact_name?.charAt(0) || "U"}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <h4 className="font-black text-xs text-slate-900 truncate">
                        {conv.contact_name}
                      </h4>
                      <span className="text-[9px] font-bold text-slate-400 font-mono">
                        {conv.last_message_at
                          ? new Date(conv.last_message_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                          : ""}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 font-mono font-bold mb-1">
                      {conv.phone_number}
                    </p>

                    <p className="text-xs text-slate-600 truncate font-medium">
                      {conv.last_message || "No messages"}
                    </p>
                  </div>

                  {conv.is_ai_active && (
                    <span title="AI is responding" className="shrink-0 p-1 bg-purple-100 text-purple-700 rounded-md">
                      <Bot size={12} />
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ডান পাশ: চ্যাট থ্রেড */}
      {activeConv ? (
        <div className="flex-1 flex flex-col bg-[#EFEAE2]/30 relative">
          
          {/* চ্যাট হেডার */}
          <div className="p-4 bg-white border-b border-slate-200 flex justify-between items-center shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-black flex items-center justify-center text-sm uppercase">
                {activeConv.contact_name?.charAt(0) || "U"}
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-sm">{activeConv.contact_name}</h3>
                <p className="text-xs font-mono text-emerald-700 font-bold flex items-center gap-1">
                  <Phone size={11} /> {activeConv.phone_number}
                </p>
              </div>
            </div>

            {/* AI অন/অফ সুইচ */}
            {activeConv.id && (
              <button
                onClick={() => toggleAISwitch(activeConv.id, activeConv.is_ai_active)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow-xs cursor-pointer ${
                  activeConv.is_ai_active
                    ? "bg-purple-100 text-purple-700 border border-purple-300 hover:bg-purple-200"
                    : "bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200"
                }`}
                title="Toggle AI Auto-Reply vs Human Control"
              >
                {activeConv.is_ai_active ? (
                  <>
                    <Bot size={14} /> AI Active (Auto-Reply)
                  </>
                ) : (
                  <>
                    <BotOff size={14} /> Human Mode (AI Paused)
                  </>
                )}
              </button>
            )}
          </div>

          {/* মেসেজ থ্রেড */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 custom-scrollbar">
            {messages.length === 0 ? (
              <div className="py-20 text-center text-slate-400 text-xs font-bold">
                No message history yet. Send a message below.
              </div>
            ) : (
              messages.map((msg) => {
                const isCustomer = msg.sender_type === "customer";
                const isAI = msg.sender_type === "ai";

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isCustomer ? "items-start" : "items-end"}`}
                  >
                    <div
                      className={`max-w-[80%] md:max-w-md p-3.5 rounded-2xl shadow-xs text-xs font-medium space-y-1 ${
                        isCustomer
                          ? "bg-white text-slate-900 border border-slate-200 rounded-tl-none"
                          : isAI
                          ? "bg-purple-600 text-white rounded-tr-none"
                          : "bg-emerald-600 text-white rounded-tr-none"
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[9px] font-black uppercase opacity-75 mb-0.5">
                        {isCustomer ? (
                          <span className="text-slate-500 flex items-center gap-1"><User size={10} /> {msg.sender_name || "Customer"}</span>
                        ) : isAI ? (
                          <span className="text-purple-200 flex items-center gap-1"><Bot size={10} /> AI Agent</span>
                        ) : (
                          <span className="text-emerald-200 flex items-center gap-1"><Sparkles size={10} /> {msg.sender_name || "Staff"}</span>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed whitespace-pre-wrap select-text">{msg.content}</p>

                      <div className="flex items-center justify-end gap-1 text-[9px] opacity-75 font-mono pt-1">
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {!isCustomer && (
                          msg.status === "read" ? <CheckCheck size={12} className="text-blue-300" /> : <Check size={12} />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* মেসেজ পাঠানোর ইনপুট বার */}
          <form onSubmit={handleSendMessage} className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type message to send via Meta WhatsApp API..."
              className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold outline-none focus:bg-white focus:border-emerald-500 transition text-slate-900"
            />

            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              className="p-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl transition disabled:opacity-50 active:scale-95 cursor-pointer shadow-md"
            >
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            </button>
          </form>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2">
          <MessageSquarePlus size={40} className="opacity-30" />
          <p className="font-bold text-sm">Select a conversation from the left to start chatting.</p>
        </div>
      )}

      {/* নতুন চ্যাট ওপেন করার পপআপ */}
      {isNewChatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <h3 className="font-black text-slate-900 text-base">Start New WhatsApp Chat</h3>
            <p className="text-xs text-slate-500">Enter customer or staff mobile number (with country code or 01...):</p>
            <input
              type="text"
              value={newChatPhone}
              onChange={(e) => setNewChatPhone(e.target.value)}
              placeholder="e.g. 017XXXXXXXX or 8801..."
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-sm outline-none focus:border-emerald-500"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setIsNewChatModal(false)}
                className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleStartNewChat}
                className="flex-1 py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl"
              >
                Open Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}