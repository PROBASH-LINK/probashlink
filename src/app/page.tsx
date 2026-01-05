import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Services from "@/components/Services";
import Testimonials from "@/components/Testimonials";
import CTA from "@/components/CTA";
import Footer from "@/components/Footer";
// FloatingUI এখান থেকে বাদ দেওয়া হয়েছে

export default function Home() {
  return (
    <main className="bg-white min-h-screen font-sans">
      <Navbar />
      <Hero />
      <Services />
      <Testimonials />
      <CTA />
      <Footer />
      {/* এখান থেকেও বাদ দেওয়া হয়েছে */}
    </main>
  );
}