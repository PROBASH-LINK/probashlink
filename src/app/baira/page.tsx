"use client";

import React from 'react';
import { Printer, ChevronRight, Search } from 'lucide-react';
import Navbar from "@/components/Navbar";
import dynamic from "next/dynamic";

const Footer = dynamic(() => import("@/components/Footer"), { ssr: false });

export default function BairaVerificationPage() {
  
  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  return (
    <main className="min-h-screen bg-[#F0F2F5] font-sans text-[#333]">
      <Navbar />

      <div className="max-w-[1200px] mx-auto px-4 pt-32 pb-20">
        
        {/* === TOP HEADER (BAIRA STYLE) === */}
        <div className="text-center mb-8">
          <h1 className="text-[19px] md:text-[23px] font-bold text-black uppercase leading-tight">
            BANGLADESH ASSOCIATION OF INTERNATIONAL RECRUITING AGENCIES (BAIRA)
          </h1>
          <p className="text-[14px] text-gray-700 mt-2">
            BAIRA Bhaban, 130, New Eskaton Road, Dhaka-1000, Bangladesh
          </p>
          <p className="text-[14px] text-[#006cb7] font-bold mt-1 cursor-pointer hover:underline">
            Web: www.baira.org.bd
          </p>
        </div>

        {/* === MAIN LAYOUT GRID === */}
        <div className="flex flex-col lg:flex-row gap-6">
          
          {/* --- LEFT CONTENT: MEMBER INFO CARD --- */}
          <div className="lg:w-[68%]">
            
            {/* 🎯 "Member Information" Title (Pixel Perfect) */}
            <h2 className="text-[18px] font-bold text-[#333] mb-3 text-center">
              Member Information
            </h2>

            {/* 🎯 Main Card Container (Exact border and padding) */}
            <div id="printArea" className="bg-white border border-[#ccc] rounded-[4px] p-6 flex flex-col md:flex-row gap-6 md:gap-8 min-h-[400px]">
              
              {/* Profile Image Column */}
              <div className="w-full md:w-[190px] flex-shrink-0">
                <div className="w-full inline-block">
                  <img 
                    src="https://alislahint.com/images/team/miraj.jpeg" 
                    alt="Proprietor" 
                    className="w-full h-auto border border-[#eee] p-1"
                  />
                </div>
              </div>

              {/* 🎯 Information Column (Pixel Perfect Table Alignment) */}
              <div className="flex-1">
                <table className="w-full text-[15px] border-collapse">
                  <tbody>
                    <InfoRow label="Name of Agency" value="AL ISLAH INTERNATIONAL" isBold />
                    <InfoRow label="Recruiting Licence No." value="1628" />
                    <InfoRow label="Contact Person" value="Mr. Miraj" />
                    <InfoRow label="Designation" value="Proprietor" />
                    <InfoRow label="Address" value="Ka-09, 4th Floor, Kuratoli, Khilkhet, Dhaka-1229." />
                    <InfoRow label="City" value="Dhaka" />
                    <InfoRow label="Country" value="Bangladesh" />
                    <InfoRow label="Telephone No." value="09647-160160" />
                    <InfoRow label="Mobile" value="01929-441286, 01901-883400" />
                    <InfoRow label="Fax" value="" />
                    <InfoRow label="Email" value="info@alislahint.com" />
                    <InfoRow label="Web" value="www.alislahint.com" isLink />
                  </tbody>
                </table>
              </div>
            </div>

            {/* 🎯 Print Button (Pixel Perfect Alignment to Right) */}
            <div className="flex justify-end mt-4 print:hidden">
              <button 
                onClick={handlePrint}
                className="flex items-center justify-center gap-1.5 bg-white border border-[#ccc] px-4 py-1.5 text-[14px] rounded-[4px] hover:bg-gray-50 transition text-[#333]"
              >
                <Printer size={16} /> Print
              </button>
            </div>
          </div>

          {/* --- RIGHT SIDEBAR: WIDGETS --- */}
          <div className="lg:w-[32%] space-y-5 print:hidden">
            
            {/* Widget 1: President */}
            <SidebarWidget borderColor="border-[#006cb7]">
                <div className="flex flex-col items-center text-center">
                    <div className="w-[130px] h-[160px] border-[4px] border-[#006cb7] mb-3 overflow-hidden">
                        <img 
                            src="https://www.baira.org.bd/assets/images/Asraf_hosen.jpg" 
                            alt="মোঃ আশরাফ হোসেন" 
                            className="w-full h-full object-cover"
                        />
                    </div>
                    <h3 className="font-bold text-[#006cb7] text-[16px]">মোঃ আশরাফ হোসেন</h3>
                    <p className="text-[12px] leading-[1.4] text-[#555] mt-1 font-medium">
                        অতিরিক্ত মহাপরিচালক (যুগ্মসচিব) জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো ও প্রশাসক, বায়রা
                    </p>
                </div>
            </SidebarWidget>

            {/* Widget 2: Secretary General */}
            <SidebarWidget borderColor="border-[#006cb7]">
                <div className="flex flex-col items-center text-center py-2">
                    <div className="w-[140px] h-[100px] border-[3px] border-[#006cb7] mb-4 flex items-center justify-center bg-gray-50">
                        <img 
                            src="/images/p.jpg" 
                            alt="BAIRA" 
                            className="w-[70px] h-auto opacity-80"
                        />
                    </div>
                    <h3 className="font-bold text-[#333] text-[14px] uppercase tracking-wide">SECRETARY GENERAL NAME</h3>
                    <p className="text-[12px] text-gray-500 font-bold uppercase mt-1">Secretary General, BAIRA</p>
                </div>
            </SidebarWidget>

            {/* Widget 3: Member Search */}
            <SidebarWidget borderColor="border-[#006cb7]">
                <h3 className="font-black text-[#006cb7] text-[17px] uppercase mb-4 border-b border-gray-200 pb-2">
                    MEMBER SEARCH
                </h3>
                <div className="space-y-4">
                    <input 
                        type="text" 
                        placeholder="Search by Member/Agency/RL No."
                        className="w-full border border-[#ccc] p-2.5 text-[13px] outline-none focus:border-[#006cb7] rounded-[3px]"
                    />
                    <div className="flex gap-2">
                        <div className="flex-1 relative">
                            <select className="w-full border border-[#ccc] p-2.5 text-[13px] outline-none appearance-none bg-white rounded-[3px]">
                                <option>RL No.</option>
                                <option>Agency Name</option>
                            </select>
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-500 text-[10px]">▼</div>
                        </div>
                        <button className="bg-[#007cc2] text-white px-5 py-2 text-[13px] font-bold rounded-[3px] hover:bg-[#005fa3] transition uppercase">
                           Search
                        </button>
                    </div>
                    {/* Alphabet Index */}
                    <div className="flex flex-wrap gap-[6px] text-[12px] font-bold text-[#006cb7] pt-1">
                        {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((char) => (
                            <span key={char} className="cursor-pointer hover:text-red-600 transition">{char}</span>
                        ))}
                    </div>
                </div>
            </SidebarWidget>

            {/* Widget 4: Notices */}
            <SidebarWidget borderColor="border-[#006cb7]">
                <h3 className="font-black text-[#006cb7] text-[17px] uppercase mb-4 border-b border-gray-200 pb-2">NOTICES</h3>
                <ul className="space-y-3">
                    <NoticeItem text="ছুটির বিজ্ঞপ্তি (বাংলা নববর্ষ..." />
                    <NoticeItem text="FOOMA JAPAN 2026-Food Processing Technology Expo সংক্রান্ত" />
                    <NoticeItem text="ঈদ-উল-ফিতর এর ছুটির বিজ্ঞপ্তি" />
                </ul>
                <div className="flex justify-end mt-4 pt-2 border-t border-gray-100">
                    <button className="text-[12px] font-bold text-[#555] hover:text-[#006cb7] flex items-center transition">
                        See More <ChevronRight size={14} />
                    </button>
                </div>
            </SidebarWidget>

          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}

// --- 🎯 পিক্সেল পারফেক্ট টেবিল রো ---
function InfoRow({ label, value, isBold = false, isLink = false }: any) {
  return (
    <tr className="align-top">
      {/* Label: Regular font, dark grey */}
      <td className="py-[6px] w-[190px] text-[#333] text-[15px] leading-[1.4]">
        {label}
      </td>
      {/* Colon: Bold, properly spaced */}
      <td className="py-[6px] w-[20px] font-bold text-[#333] text-center leading-[1.4]">
        :
      </td>
      {/* Value: Regular or Bold based on prop */}
      <td className={`py-[6px] pl-1 leading-[1.4] text-[15px] ${isBold ? 'font-bold text-black text-[16px]' : 'text-[#333]'}`}>
        {isLink ? (
          <a href={`http://${value}`} target="_blank" rel="noopener noreferrer" className="text-[#006cb7] hover:underline">
            {value}
          </a>
        ) : (
          value || ""
        )}
      </td>
    </tr>
  );
}

// --- সাইডবার কার্ড ---
function SidebarWidget({ children, borderColor }: any) {
  return (
    <div className={`bg-white p-5 border border-gray-200 border-b-[4px] ${borderColor} rounded-[3px] shadow-sm`}>
      {children}
    </div>
  );
}

// --- নোটিশ আইটেম ---
function NoticeItem({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-2 group cursor-pointer">
      <div className="w-[5px] h-[5px] rounded-full bg-[#888] mt-[8px] group-hover:bg-[#006cb7] transition-colors flex-shrink-0"></div>
      <span className="text-[14px] text-[#444] group-hover:text-[#006cb7] transition-colors leading-[1.4]">
        {text}
      </span>
    </li>
  );
}