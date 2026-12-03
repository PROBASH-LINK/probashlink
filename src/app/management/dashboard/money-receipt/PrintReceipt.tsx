// ফাইল পাথ: src/app/management/dashboard/money-receipt/PrintReceipt.tsx
"use client";

import Image from "next/image";
import {companyDetails} from '@/lib/companies/catalog';
import { useRef } from "react";
import * as htmlToImage from "html-to-image"; // 🚀 মডার্ন প্যাকেজ ইম্পোর্ট করা হলো
import toast from "react-hot-toast";

// --- Number to English Words Converter ---
const toWords = (num: number): string => {
  const first =['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens =['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const mad = ['', 'Thousand', 'Lakh', 'Crore'];
  let word = '';
  const helper = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return first[n] + ' ';
    if (n < 100) return tens[Math.floor(n / 10)] + ' ' + helper(n % 10);
    return first[Math.floor(n / 100)] + ' Hundred ' + helper(n % 100);
  };
  if (num === 0) return 'Zero';
  const chunks =[];
  chunks.push(num % 1000);
  num = Math.floor(num / 1000);
  chunks.push(num % 100);
  num = Math.floor(num / 100);
  chunks.push(num % 100);
  num = Math.floor(num / 100);
  chunks.push(num % 100);
  for (let j = 0; j < chunks.length; j++) {
    const part = helper(chunks[j]);
    if (part) word = part + mad[j] + ' ' + word;
  }
  return word.trim() + " Taka Only";
};

// 🚀 আগের সুন্দর কালারটি আবার ফিরিয়ে আনা হলো
const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";
const PRIMARY_HEX = "oklch(0.63 0.19 147.2)";

export type ReceiptBrand={name:string;license:string;address:string;phone:string;logo:string;affiliation?:string};
export default function PrintReceipt({ printReceipt: rawReceipt, onClose,brand }: { printReceipt: Record<string, unknown>, onClose: () => void;brand?:ReceiptBrand }) {
  const printReceipt = {
    voucher_no: String(rawReceipt.voucher_no ?? ''), passport_name: String(rawReceipt.passport_name ?? ''),
    date: String(rawReceipt.date ?? ''), admin: String(rawReceipt.admin ?? ''), method: String(rawReceipt.method ?? ''),
    note: String(rawReceipt.note ?? ''), status: String(rawReceipt.status ?? ''), transaction_id: String(rawReceipt.transaction_id ?? ''),
    amount: Number(rawReceipt.amount ?? 0), gross_amount: Number(rawReceipt.gross_amount ?? 0), charge_amount: Number(rawReceipt.charge_amount ?? 0),
  };
  const receiptRef = useRef<HTMLDivElement>(null);
  const signatureUrl = "/sing.png";
  const reversed = printReceipt.status === 'Reversed';

  // 🚀 Download as PNG Logic using html-to-image
  const handleDownloadPNG = async () => {
    if (!receiptRef.current) return;
    const toastId = toast.loading("Generating High Quality Image...");
    try {
        // htmlToImage ব্রাউজারের নেটিভ রেন্ডারিং ব্যবহার করে
        const dataUrl = await htmlToImage.toPng(receiptRef.current, {
            quality: 1,
            pixelRatio: 3,
            backgroundColor: '#ffffff'
        });

        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = `${reversed ? 'Reversed_Receipt' : 'Money_Receipt'}_${printReceipt.voucher_no}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        toast.success("Image Downloaded Successfully!", { id: toastId });
    } catch (error) {
        console.error("Failed to generate image", error);
        toast.error("Failed to download image", { id: toastId });
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/80 backdrop-blur-sm flex justify-center items-start overflow-y-auto print:fixed print:inset-0 print:bg-surface-white print:p-0 print:block">
        <div className="w-full h-full md:h-auto overflow-x-auto flex justify-center items-start p-4 pt-24 md:p-10 md:pt-28">
            <div className="w-[850px] min-w-[850px] bg-surface-white relative animate-in fade-in duration-300 shadow-2xl print:w-[100%] print:min-w-0 print:max-w-none print:shadow-none print:m-0 print:static rounded-xl print:rounded-none">

                {/* Action Buttons (Hidden on Print & Download) */}
                <div className="absolute -top-16 right-0 flex gap-3 print:hidden z-50">
                    <button onClick={handleDownloadPNG} className="bg-action-emerald-600 text-white px-5 py-2.5 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg hover:bg-emerald-700 hover:-translate-y-0.5 transition-all flex items-center gap-2">
                        <span>🖼️</span> {reversed ? 'Download Reversed Copy' : 'Download PNG'}
                    </button>

                    <button onClick={() => window.print()} className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2.5 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg hover:opacity-90 hover:-translate-y-0.5 transition-all flex items-center gap-2`}>
                        <span>🖨️</span> {reversed ? 'Print Reversed Copy' : 'Print Receipt'}
                    </button>

                    <button onClick={onClose} className="bg-surface-white text-ink-red-700 border border-line-red-100 px-5 py-2.5 rounded-xl font-black text-sm uppercase tracking-widest shadow-sm hover:bg-surface-red-50 transition-all">
                        ✕ Close
                    </button>
                </div>

                {/* Receipt Paper Area (This section gets captured for PNG) */}
                <div ref={receiptRef} className="theme-paper bg-surface-white relative p-10 font-serif text-ink-black overflow-hidden print:p-0">

                    {reversed && <div role="note" className="relative z-10 mb-6 border-4 border-black bg-white p-4 text-center font-sans font-bold text-black">
                        <p className="text-2xl">REVERSED — NOT A VALID PAYMENT RECEIPT</p>
                        <p>হিসাব প্রত্যাহৃত — এটি বৈধ টাকা গ্রহণের রসিদ নয়।</p>
                        <p className="mt-1 text-sm">Historical record only · মূল রসিদ ইতিহাসের জন্য সংরক্ষিত</p>
                    </div>}

                    {/* Top Left Design Elements */}
                    <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden print:block">
                        <div className={`w-4 h-[120px] ${PRIMARY_COLOR_CLASS} absolute left-0 top-0 print:print-color-adjust-exact`}></div>
                        <div className={`h-4 w-[120px] ${PRIMARY_COLOR_CLASS} absolute left-0 top-0 print:print-color-adjust-exact`}></div>
                    </div>

                    {/* Top Right Design Element */}
                    <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden print:block">
                        <div className={`w-2 h-[80px] ${PRIMARY_COLOR_CLASS} absolute right-0 top-10 print:print-color-adjust-exact`}></div>
                    </div>

                    {/* Header Section */}
                    <div className="flex justify-between items-start mb-6 pl-6 relative z-10 print:flex print:flex-row">
                        <div className="pt-4 flex flex-col items-center">
                            <h1 className="text-6xl font-sans font-black tracking-tighter text-ink-black leading-none">
                                {brand?<Image src={brand.logo} alt={brand.name} width={240} height={90} unoptimized style={(brand.logo===companyDetails.mahmuda.logo||brand.logo===companyDetails.ayman.logo)?{width:240,height:90,objectFit:'contain',background:'#fff'}:undefined}/>:<><span className="text-[#00AEEF] print:text-[#00AEEF]">AL</span> <span className="text-[#ED1C24] print:text-[#ED1C24]">ISLAH</span></>}
                            </h1>
                            <p className="text-sm font-bold tracking-widest uppercase text-ink-black mt-1 text-center w-full">{brand?.affiliation??brand?.license??'INTERNATIONAL RL-1628'}</p>
                        </div>
                        <div className="text-right pt-2 text-sm leading-relaxed text-ink-black">
                            <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1 print:text-[#ED1C24]">{brand?.name??'AL ISLAH INT'}</h2>
                            <p className="font-semibold text-ink-black">{brand?.address??'KA-9, KURATOLI'}</p>
                            {!brand&&<p className="font-semibold text-ink-black">KHILKHET, DHAKA-1229</p>}
                            {!brand&&<p className="text-ink-black underline font-semibold">info@alislahint.com</p>}
                            <p className="font-bold text-ink-black">{brand?.phone??'09647-160160'}</p>
                        </div>
                    </div>

                    {/* Receipt Title */}
                    <div className="flex justify-center mb-8 relative z-10">
                        <div className={`${PRIMARY_COLOR_CLASS} text-white px-12 py-2 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[oklch(0.63_0.19_147.2)] print:print-color-adjust-exact`}>
                            <h2 className="text-xl font-bold uppercase tracking-widest text-white">{reversed ? 'Reversed Receipt · Historical Copy' : 'Money Receipt'}</h2>
                        </div>
                    </div>

                    {brand&&<p className="text-center text-sm font-bold mb-4">Status: {printReceipt.status??'Unverified'}{printReceipt.status!=='Approved'?' · Payment not approved':''}</p>}
                    {/* Receipt Data */}
                    <div className="space-y-6 px-4 relative z-10 text-base font-medium text-ink-black">
                        <div className="flex justify-between items-end">
                            <div className="flex items-end gap-2 w-1/3">
                                <span className="whitespace-nowrap font-bold text-ink-black">Reg. No.</span>
                                <div className="border-b-2 border-dotted border-black flex-1 text-center font-mono font-bold text-ink-black">{printReceipt.voucher_no}</div>
                            </div>
                            <div className="flex items-end gap-2 w-1/3 justify-end">
                                <span className="whitespace-nowrap font-bold text-ink-black">Date :</span>
                                <div className="border-b-2 border-dotted border-black w-32 text-center font-bold text-ink-black">{printReceipt.date}</div>
                            </div>
                        </div>

                        <div className="flex items-end gap-2">
                            <span className="whitespace-nowrap font-bold text-ink-black">{reversed ? 'Name on original receipt' : 'Received with thanks from'}</span>
                            <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold uppercase text-lg text-ink-black">{printReceipt.passport_name}</div>
                        </div>

                        <div className="flex items-end gap-2">
                            <span className="whitespace-nowrap font-bold text-ink-black">Amount of pay</span>
                            <div className="border-b-2 border-dotted border-black flex-1 px-4 italic font-bold text-ink-black capitalize">{toWords(printReceipt.amount)}</div>
                        </div>

                        {/* Charge Breakdown */}
                        <div className="mt-4 border border-black p-4 text-sm bg-surface-slate-50 print:bg-surface-slate-50 print:print-color-adjust-exact">
                            <div className="flex justify-between border-b border-dotted border-gray-400 pb-1 mb-1">
                                <span>{reversed ? 'Original recorded gross amount' : 'Gross Amount Sent by Client'} ({printReceipt.method} {printReceipt.transaction_id ? `- TrxID: ${printReceipt.transaction_id}` : ''})</span>
                                <span className="font-bold">{printReceipt.gross_amount?.toLocaleString() || printReceipt.amount?.toLocaleString()} ৳</span>
                            </div>
                            <div className="flex justify-between border-b border-dotted border-gray-400 pb-1 mb-1 text-ink-red-700 print:text-ink-red-600 print:print-color-adjust-exact">
                                <span>Less: Bank / Online Charge</span>
                                <span className="font-bold">- {printReceipt.charge_amount?.toLocaleString() || "0"} ৳</span>
                            </div>
                            <div className="flex justify-between pt-1">
                                <span className="font-black uppercase">{reversed ? 'Original net amount — reversed' : 'Net Amount Credited to Account'}</span>
                                <span className="font-black text-lg">{printReceipt.amount?.toLocaleString()} ৳</span>
                            </div>
                        </div>

                        {/* Note */}
                        {printReceipt.note && (
                            <div className="text-sm mt-2"><span className="font-bold">Note: </span>{printReceipt.note}</div>
                        )}

                        {/* Total Box */}
                        <div className="flex items-center mt-6">
                            <span className="font-bold mr-2 text-ink-black">{reversed ? 'Reversed amount' : 'Pay'}</span>
                            <div className="border-[3px] border-black px-6 py-2 min-w-[200px] text-xl font-black bg-surface-white text-ink-black text-center">
                                ৳ {printReceipt.amount?.toLocaleString()} /-
                            </div>
                        </div>
                    </div>

                    {/* 🚀 SIGNATURE SECTION */}
                    {!reversed && <div className="mt-20 px-4 flex justify-between items-end relative z-10 pb-12">

                        {/* Receiver Side (Name above, Received By below line) */}
                        <div className="text-center flex flex-col items-center">
                            <p className="text-sm font-black text-ink-black uppercase tracking-wider">{brand?(printReceipt.admin||'—'):'MINHAJUL ISLAM SHAHIN'}</p>
                            <p className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest mb-1">{brand?'Receipt submitted by':'Account Manager'}</p>
                            <div className="w-60 border-t-2 border-black mt-1 mb-1"></div>
                            <p className="text-sm font-bold text-ink-black uppercase">Received by</p>
                        </div>

                        {/* Authorized Signature Side */}
                        <div className="text-center relative flex flex-col items-center">
                            {/* Signature Image */}
                            <div className="absolute -top-12">
                                {!brand&&<Image src={signatureUrl} alt="Signature" width={100} height={50} className="object-contain" />}
                            </div>
                            <div className="w-60 border-t-2 border-black mb-1 relative z-10"></div>
                            <p className="text-sm font-bold text-ink-black uppercase tracking-wider">Authorized Signature</p>
                            <p className="text-xs font-semibold text-ink-gray-600 uppercase mt-0.5">{brand?.name??'Al Islah International'}</p>
                        </div>
                    </div>}

                    {/* Bottom Design Elements */}
                    <div className="absolute bottom-0 left-0 right-0 h-4 flex print:h-4">
                        <div className={`w-1/3 ${PRIMARY_COLOR_CLASS} print:print-color-adjust-exact`}></div>
                        <div className="w-1/3 bg-slate-700 print:bg-slate-700 print:print-color-adjust-exact"></div>
                        <div className="w-1/3 bg-[#ED1C24] print:bg-[#ED1C24] print:print-color-adjust-exact"></div>
                    </div>

                    <div className={`absolute bottom-4 left-0 w-0 h-0 border-l-[50px] border-l-[oklch(0.63_0.19_147.2)] border-t-[30px] border-t-transparent border-b-[0px] border-b-transparent print:print-color-adjust-exact`}></div>
                </div>

            </div>
        </div>
    </div>
  );
}
