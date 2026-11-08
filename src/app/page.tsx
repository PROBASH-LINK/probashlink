import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Services from "@/components/Services";
import Testimonials from "@/components/Testimonials";
import CTA from "@/components/CTA";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <main className="bg-surface-white min-h-screen font-sans">
      <Navbar />
      <Hero />
      
      {/* 
         যেহেতু আপনি ডাটা ফাস্ট লোড করতে চান, তাই আপনার ডাটা ফেচিং লজিক (useQuery) 
         এই 'Services' কম্পোনেন্টের ভেতরে থাকতে হবে। 
         Services কম্পোনেন্টটি অবশ্যই 'use client' হতে হবে।
      */}
      <Services />
      
      <Testimonials />
      <CTA />
      <Footer />
    </main>
  );
}