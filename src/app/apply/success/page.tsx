"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";

export default function SuccessPage() {
  return (
    <main className="bg-white min-h-screen">
      <Navbar />
      <section className="py-20 px-6 text-center">
        <div className="max-w-lg mx-auto">
          <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-8 animate-bounce">
            <span className="text-5xl">✅</span>
          </div>
          <h1 className="text-4xl font-extrabold text-gray-900 mb-4">Thank You!</h1>
          <p className="text-xl text-gray-500 mb-10 leading-relaxed">
            Your application has been received successfully. One of our staff members will contact you shortly.
          </p>
          <Link href="/">
            <button className="bg-gray-900 text-white px-10 py-4 rounded-2xl font-bold text-lg hover:bg-black transition shadow-xl active:scale-95">
              Go Back to Home
            </button>
          </Link>
        </div>
      </section>
      <Footer />
    </main>
  );
}