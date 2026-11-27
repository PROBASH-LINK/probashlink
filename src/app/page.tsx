import { headers } from 'next/headers';
import { isCompanyHome } from '@/components/market/routes';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { marketMetadata } from '@/components/market/metadata';
import PublicMarketLayout from '@/components/market/PublicMarketLayout';
import MarketHome from '@/components/market/MarketHome';
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Services from "@/components/Services";
import Testimonials from "@/components/Testimonials";
import CTA from "@/components/CTA";
import Footer from "@/components/Footer";

function CompanyHome() {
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

export async function generateMetadata() {
  const host = (await headers()).get('host') || '';
  if (isCompanyHome(host, '/')) return {};
  return { ...marketMetadata, alternates: { canonical: '/' } };
}

export default async function Home() {
  const host = (await headers()).get('host') || '';
  if (isCompanyHome(host, '/')) return <CompanyHome />;
  // The Saudi medical band uses the Medical portal's own gate (owner, 26 Nov 2026), like the header entry.
  return <PublicMarketLayout><MarketHome medicalBooking={medicalPreviewEnabled(host)} /></PublicMarketLayout>;
}
