"use client";

import Image from "next/image";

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
  let chunks =[];
  chunks.push(num % 1000); 
  num = Math.floor(num / 1000);
  chunks.push(num % 100); 
  num = Math.floor(num / 100);
  chunks.push(num % 100); 
  num = Math.floor(num / 100);
  chunks.push(num % 100); 
  for (let j = 0; j < chunks.length; j++) {
    let part = helper(chunks[j]);
    if (part) word = part + mad[j] + ' ' + word;
  }
  return word.trim() + " Taka Only";
};

const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";

export default function PrintReceipt({ printReceipt, onClose }: { printReceipt: any, onClose: () => void }) {
  const logoUrl = "/images/logo.png";

  return (
    <div className="fixed inset-0 z-[200] bg-white/90 backdrop-blur-sm flex justify-center items-start overflow-y-auto print:fixed print:inset-0 print:bg-white print:p-0 print:block">
        <div className="w-full h-full md:h-auto overflow-x-auto flex justify-center items-start p-4 pt-20 md:p-10 md:pt-24">
            <div className="w-[850px] min-w-[850px] bg-white relative p-6 md:p-10 animate-in fade-in duration-300 shadow-2xl print:w-[100%] print:min-w-0 print:max-w-none print:p-8 print:shadow-none print:m-0 print:static">
                
                <div className="absolute -top-14 right-0 flex gap-2 print:hidden z-50">
                    <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold shadow-md hover:bg-blue-700 transition">Download PDF</button>
                    <button onClick={() => window.print()} className={`${PRIMARY_COLOR_CLASS} text-white px-4 py-2 rounded-lg font-bold shadow-md hover:opacity-90 transition`}>Print</button>
                    <button onClick={onClose} className="bg-slate-200 text-slate-600 px-4 py-2 rounded-lg font-bold hover:bg-slate-300 transition">Close</button>
                </div>

                <div className="bg-white relative p-8 font-serif border border-slate-300 print:border-none print:p-0 text-black">
                    <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden print:block">
                        <div className={`w-4 h-[120px] ${PRIMARY_COLOR_CLASS} absolute left-0 top-0 print:print-color-adjust-exact`}></div>
                        <div className={`h-4 w-[120px] ${PRIMARY_COLOR_CLASS} absolute left-0 top-0 print:print-color-adjust-exact`}></div>
                    </div>
                    <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden print:block">
                        <div className={`w-2 h-[80px] ${PRIMARY_COLOR_CLASS} absolute right-0 top-10 print:print-color-adjust-exact`}></div>
                    </div>
                    <div className="flex justify-between items-start mb-6 pl-6 relative z-10 print:flex print:flex-row">
                        <div className="pt-4 flex flex-col items-center">
                            <h1 className="text-6xl font-sans font-black tracking-tighter text-black leading-none">
                                <span className="text-[#00AEEF] print:text-[#00AEEF]">AL</span> <span className="text-[#ED1C24] print:text-[#ED1C24]">ISLAH</span>
                            </h1>
                            <p className="text-sm font-bold tracking-widest uppercase text-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
                        </div>
                        <div className="text-right pt-2 text-sm leading-relaxed text-black">
                            <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1 print:text-[#ED1C24]">AL ISLAH INT</h2>
                            <p className="font-semibold text-black">KA-9, KURATOLI</p>
                            <p className="font-semibold text-black">KHILKHET, DHAKA-1229</p>
                            <p className="text-black underline font-semibold">info@alislahint.com</p>
                            <p className="font-bold text-black">09647-160160</p>
                        </div>
                    </div>
                    <div className="flex justify-center mb-8 relative z-10">
                        <div className={`${PRIMARY_COLOR_CLASS} text-white px-12 py-2 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[oklch(0.63_0.19_147.2)] print:print-color-adjust-exact`}>
                            <h2 className="text-xl font-bold uppercase tracking-widest text-white">Money Receipt</h2>
                        </div>
                    </div>
                    <div className="space-y-6 px-4 relative z-10 text-base font-medium text-black">
                        <div className="flex justify-between items-end">
                            <div className="flex items-end gap-2 w-1/3">
                                <span className="whitespace-nowrap font-bold text-black">Reg. No.</span>
                                <div className="border-b-2 border-dotted border-black flex-1 text-center font-mono font-bold text-black">{printReceipt.voucher_no}</div>
                            </div>
                            <div className="flex items-end gap-2 w-1/3 justify-end">
                                <span className="whitespace-nowrap font-bold text-black">Date :</span>
                                <div className="border-b-2 border-dotted border-black w-32 text-center font-bold text-black">{printReceipt.date}</div>
                            </div>
                        </div>
                        <div className="flex items-end gap-2">
                            <span className="whitespace-nowrap font-bold text-black">Received with thanks from</span>
                            <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold uppercase text-lg text-black">{printReceipt.passport_name}</div>
                        </div>
                        <div className="flex items-end gap-2">
                            <span className="whitespace-nowrap font-bold text-black">Amount of pay</span>
                            <div className="border-b-2 border-dotted border-black flex-1 px-4 italic font-bold text-black capitalize">{toWords(printReceipt.amount)}</div>
                        </div>
                        
                        {/* --- Charge Breakdown in Print --- */}
                        <div className="mt-4 border border-black p-4 text-sm bg-slate-50 print:bg-slate-50 print:print-color-adjust-exact">
                            <div className="flex justify-between border-b border-dotted border-gray-400 pb-1 mb-1">
                                <span>Gross Amount Sent by Client ({printReceipt.method} {printReceipt.transaction_id ? `- TrxID: ${printReceipt.transaction_id}` : ''})</span>
                                <span className="font-bold">{printReceipt.gross_amount?.toLocaleString() || printReceipt.amount?.toLocaleString()} ৳</span>
                            </div>
                            <div className="flex justify-between border-b border-dotted border-gray-400 pb-1 mb-1 text-red-600 print:text-red-600 print:print-color-adjust-exact">
                                <span>Less: Bank / Online Charge</span>
                                <span className="font-bold">- {printReceipt.charge_amount?.toLocaleString() || "0"} ৳</span>
                            </div>
                            <div className="flex justify-between pt-1">
                                <span className="font-black uppercase">Net Amount Credited to Account</span>
                                <span className="font-black text-lg">{printReceipt.amount?.toLocaleString()} ৳</span>
                            </div>
                        </div>
                        
                        {printReceipt.note && (
                            <div className="text-sm mt-2"><span className="font-bold">Note: </span>{printReceipt.note}</div>
                        )}

                        <div className="flex items-center mt-6">
                            <span className="font-bold mr-2 text-black">Pay</span>
                            <div className="border-[3px] border-black px-6 py-2 min-w-[200px] text-xl font-black bg-white text-black text-center">
                                ৳ {printReceipt.amount?.toLocaleString()} /-
                            </div>
                        </div>
                    </div>
                    <div className="mt-20 px-4 flex justify-between items-end relative z-10 pb-8">
                        <div className="text-center">
                            <div className="w-40 border-t-2 border-black mb-1"></div>
                            <p className="text-sm font-bold text-black">Received by</p>
                        </div>
                        <div className="text-center">
                            <div className="w-40 border-t-2 border-black mb-1"></div>
                            <p className="text-sm font-bold text-black">Authorized Signature</p>
                        </div>
                    </div>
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