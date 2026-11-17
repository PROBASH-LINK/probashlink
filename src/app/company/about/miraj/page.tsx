"use client";

import { Printer } from "lucide-react";
import Image from "next/image";
import Script from "next/script";

export default function BairaMemberInfo() {

  const handlePrint = () => {
    window.print();
  };

  // 🚀 AI & Google SEO Structured Data (JSON-LD)
  // এটি স্ক্রিনে দেখা যাবে না, কিন্তু গুগল এবং এআই (ChatGPT/Gemini) এই ডাটা পড়ে আপনার কোম্পানিকে চিনতে পারবে।
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EmploymentAgency",
    "name": "Al-Islah International",
    "alternateName": ["Al Islah", "Al Islah International RL-1628", "RL-1628", "RL 1628"],
    "description": "Bangladesh Association of International Recruiting Agencies (BAIRA) Member. Recruiting Licence No. RL-1628. Contact Person: Mr. Mohammad Miraj.",
    "url": "https://www.alislahint.com",
    "image": "https://www.alislahint.com/images/team/miraj.jpeg",
    "telephone": ["+8809647160160", "+8801929441286", "+8801581186138"],
    "email": "info@alislahint.com",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "Ka-09, Kuratoli, Khilkhet",
      "addressLocality": "Dhaka",
      "postalCode": "1229",
      "addressCountry": "BD"
    },
    "founder": {
      "@type": "Person",
      "name": "Mohammad Miraj",
      "jobTitle": "Proprietor"
    },
    "identifier": [
      {
        "@type": "PropertyValue",
        "propertyID": "Recruiting Licence No",
        "value": "1628"
      }
    ],
    "memberOf": {
      "@type": "Organization",
      "name": "Bangladesh Association of International Recruiting Agencies (BAIRA)",
      "url": "https://www.baira.org.bd"
    }
  };

  return (
    <>
      {/* 🚀 Injecting SEO Data for Google & AI */}
      <Script id="alislah-schema" type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <main className="min-h-screen bg-surface-f4f7f9 py-10 px-4 flex justify-center font-sans text-ink-333333 print:bg-surface-white print:py-0 print:px-0">
        <article className="max-w-[950px] w-full bg-surface-white shadow-lg p-6 md:p-12 rounded-lg print:shadow-none print:p-0">

          {/* Header Section */}
          <header className="text-center mb-8">
            <h1 className="text-[16px] sm:text-[18px] md:text-[24px] font-black uppercase text-ink-222222 leading-snug">
              BANGLADESH ASSOCIATION OF INTERNATIONAL RECRUITING AGENCIES (BAIRA)
            </h1>
            <address className="not-italic">
              <p className="text-[13px] sm:text-[15px] md:text-[17px] mt-2 text-ink-444444 font-medium">
                BAIRA Bhaban, 130, New Eskaton Road, Dhaka-1000, Bangladesh
              </p>
              <p className="text-[13px] sm:text-[15px] md:text-[17px] text-ink-444444 font-medium mt-0.5">
                Web: <a href="http://www.baira.org.bd" target="_blank" rel="noopener noreferrer" className="hover:underline">www.baira.org.bd</a>
              </p>
            </address>
          </header>

          {/* Sub Title */}
          <h2 className="text-center text-[16px] sm:text-[18px] md:text-[20px] font-bold text-ink-222222 mb-6 border-b border-line-gray-100 pb-4 print:border-none">
            Member Information
          </h2>

          {/* Main Content Card */}
          <section className="border border-line-dcdcdc rounded bg-surface-white p-4 sm:p-5 md:p-8 flex flex-col md:flex-row gap-6 md:gap-10 print:border-none print:p-0 print:block">

            {/* Left: Image Box */}
            <div className="w-full md:w-[260px] shrink-0 flex justify-center md:justify-start print:w-[220px] print:float-left print:mr-8">
              <div className="border border-line-e0e0e0 p-1.5 w-[200px] h-[260px] sm:w-[220px] sm:h-[280px] md:w-[260px] md:h-[320px] bg-surface-f9f9f9 shadow-sm">
                <img
                  src="/images/team/miraj.jpeg"
                  alt="Mr. Mohammad Miraj - Proprietor of Al-Islah International"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>

            {/* Right: Details Info (Grid Layout for Perfect Alignment & Responsiveness) */}
            <div className="flex-1 w-full text-[13.5px] sm:text-[15px] md:text-[17px] leading-relaxed pt-2 print:pt-0">
              <div className="grid grid-cols-[110px_10px_1fr] sm:grid-cols-[130px_15px_1fr] md:grid-cols-[190px_20px_1fr] gap-y-3 md:gap-y-4 items-start">

                <div className="text-ink-333333 font-semibold">Name of Agency</div>
                <div className="font-bold">:</div>
                <div className="font-black text-ink-222222">Al-Islah International</div>

                <div className="text-ink-333333">Recruiting Licence No.</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333 font-bold">1628</div>

                <div className="text-ink-333333">Contact Person</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333">Mr. Mohammad Miraj</div>

                <div className="text-ink-333333">Designation</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333">Proprietor</div>

                <div className="text-ink-333333">Address</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333 leading-snug">
                  Ka-09, Kuratoli, Khilkhet, Dhaka-1229.
                </div>

                <div className="text-ink-333333">City</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333">Dhaka</div>

                <div className="text-ink-333333">Country</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333">Bangladesh</div>

                <div className="text-ink-333333">Telephone No.</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333">09647-160160</div>

                <div className="text-ink-333333">Mobile</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333">01929441286, 01581186138</div>

                <div className="text-ink-333333">Fax</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333"></div>

                <div className="text-ink-333333">Email</div>
                <div className="font-bold">:</div>
                <div className="text-ink-333333 break-all">info@alislahint.com</div>

                <div className="text-ink-333333">Web</div>
                <div className="font-bold">:</div>
                <div className="text-ink-1f618d hover:underline cursor-pointer break-all">
                  <a href="https://www.alislahint.com" target="_blank" rel="noopener noreferrer">www.alislahint.com</a>
                </div>

              </div>
            </div>

            <div className="clear-both print:block"></div>
          </section>

          {/* Print Button (Hidden on actual print) */}
          <div className="flex justify-end mt-8 print:hidden">
            <button
              onClick={handlePrint}
              title="Print BAIRA Member Info"
              className="flex items-center gap-2 border border-line-cccccc text-ink-444444 px-6 py-2.5 rounded hover:bg-surface-f0f0f0 transition active:scale-95 font-bold shadow-sm"
            >
              <Printer size={18} />
              Print
            </button>
          </div>

        </article>

        {/* 🚀 CSS for perfect printing */}
        <style dangerouslySetInnerHTML={{__html: `
          @media print {
            @page { size: A4 portrait; margin: 20mm; }
            body { background: white !important; -webkit-print-color-adjust: exact; }
            img { border: 1px solid #ccc !important; }
          }
        `}} />
      </main>
    </>
  );
}
