"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";

export default function AboutPage() {

  // === ২৪ জন স্টাফের বিস্তারিত তালিকা ===
  const teamMembers =[
    {
      id: 1,
      name: "MOHAMMAD MIRAJ",
      role: "Managing Director",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01929-441286",
      whatsapp: "8801929441286",
      fbLink: "https://facebook.com/mirajxalislah",
      website: "/company/about/miraj",
      image: "/images/team/miraj.jpeg"
    },
    {
      id: 2,
      name: "LEMON",
      role: "General Manager",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01773-840380",
      whatsapp: "01773840380",
      fbLink: "#",
      website: "#",
      image: "/images/team/lemon.jpeg"
    },
    {
      id: 3,
      name: "RAJU",
      role: "HR MANAGER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01921-966520",
      whatsapp: "01921966520",
      fbLink: "#",
      website: "#",
      image: "/images/team/amjad.jpeg"
    },
    {
      id: 4,
      name: "SHAHIN",
      role: "ACCOUNT MANAGER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883402",
      whatsapp: "8801901883402",
      fbLink: "#",
      website: "#",
      image: "/images/team/acsahin.jpeg"
    },
    {
      id: 5,
      name: "MD NAJMUL HUDA MILTON",
      role: "ASSISTANT MANAGER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883404",
      whatsapp: "8801901883404",
      fbLink: "#",
      website: "#",
      image: "/images/team/najmul.jpeg"
    },
    {
      id: 6,
      name: "MD ARIF JUMBADAR",
      role: "ASSISTANT MANAGER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883405",
      whatsapp: "8801901883405",
      fbLink: "#",
      website: "#",
      image: "/images/team/arif.jpeg"
    },
    {
      id: 7,
      name: "MD NAJMUL HASAN NAHID",
      role: "DELEGET DEPERTMENT",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883406",
      whatsapp: "8801901883406",
      fbLink: "#",
      website: "#",
      image: "/images/team/nahid.jpeg"
    },
    {
      id: 9,
      name: "MD NAIMUL ISLAM",
      role: "DELEGET DEPERTMENT",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883408",
      whatsapp: "8801901883408",
      fbLink: "#",
      website: "#",
      image: "/images/team/naimul.jpeg"
    },
    {
      id: 10,
      name: "MD MOMIN SARKER",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883409",
      whatsapp: "8801901883409",
      fbLink: "#",
      website: "#",
      image: "/images/team/momin.jpeg"
    },
    {
      id: 11,
      name: "MD ASRAFUL ISLAM",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883410",
      whatsapp: "8801901883410",
      fbLink: "#",
      website: "#",
      image: "/images/team/asraful.jpeg"
    },
    {
      id: 12,
      name: "MD KHALID",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883411",
      whatsapp: "8801901883411",
      fbLink: "#",
      website: "#",
      image: "/images/team/khalid.jpeg"
    },
    {
      id: 13,
      name: "MD RAKIB AHMED",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883412",
      whatsapp: "8801901883412",
      fbLink: "#",
      website: "#",
      image: "/images/team/rakib.jpeg"
    },
    {
      id: 16,
      name: "MD RIYADH ISLAM",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883415",
      whatsapp: "8801901883415",
      fbLink: "#",
      website: "#",
      image: "/images/team/riyad.jpeg"
    },
    {
      id: 17,
      name: "MD FORHAD",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883416",
      whatsapp: "8801901883416",
      fbLink: "#",
      website: "#",
      image: "/images/team/forhad.jpeg"
    },
    {
      id: 18,
      name: "MD DULAL",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883417",
      whatsapp: "8801901883417",
      fbLink: "#",
      website: "#",
      image: "/images/team/dulal.jpeg"
    },
    {
      id: 20,
      name: "MD ADOR",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883419",
      whatsapp: "8801901883419",
      fbLink: "#",
      website: "#",
      image: "/images/team/ador.jpeg"
    },
    {
      id: 21,
      name: "RIPON",
      role: "MARKETING OFFICER",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883420",
      whatsapp: "8801901883420",
      fbLink: "#",
      website: "#",
      image: "/images/team/nirob.jpeg"
    },
    {
      id: 22,
      name: "MD MEHEDI",
      role: "IT Assistant",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883421",
      whatsapp: "8801901883421",
      fbLink: "#",
      website: "#",
      image: "/images/team/mehedi.jpeg"
    },
    {
      id: 23,
      name: "MD JAHANGIR ALAM",
      role: "Driver",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883422",
      whatsapp: "8801901883422",
      fbLink: "#",
      website: "#",
      image: "/images/team/mjalam.jpeg"
    },
    {
      id: 24,
      name: "MD IMRAN",
      role: "Assistant",
      company: "AL ISLAH INTERNATIONAL RL-1628",
      phone: "01901-883423",
      whatsapp: "8801901883423",
      fbLink: "#",
      website: "#",
      image: "/images/team/shahin.jpeg"
    }
  ];

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* Team Members Grid */}
      <section className="max-w-7xl mx-auto py-24 px-6">
        <div className="text-center mb-16 mt-8 md:mt-0">
            <span className="text-ink-blue-700 font-bold uppercase tracking-widest text-xs bg-surface-blue-50 px-3 py-1 rounded-full">Our Workforce</span>
            <h2 className="text-3xl md:text-4xl font-extrabold mt-4 text-ink-slate-900">
              Management & Expert Staff
            </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6 md:gap-8">
            {teamMembers.map((member, index) => (
                <div key={index} className="bg-surface-white border border-line-slate-100 rounded-2xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 p-6 flex flex-col items-center group relative overflow-hidden">

                    {/* Image */}
                    <div className="w-32 h-32 rounded-full mb-5 overflow-hidden border-4 border-line-slate-50 shadow-inner group-hover:border-line-blue-100 transition-colors">
                        <img src={member.image} alt={member.name} className="w-full h-full object-cover transform group-hover:scale-110 transition-transform duration-500" />
                    </div>

                    {/* Info */}
                    <h3 className="font-bold text-lg text-ink-slate-800 text-center mb-1">{member.name}</h3>
                    <p className="text-xs text-ink-blue-700 font-bold uppercase tracking-wider mb-1.5 bg-surface-blue-50 px-2 py-1 rounded text-center">{member.role}</p>
                    <p className="text-xs print:text-[10px] text-ink-slate-600 font-bold uppercase tracking-widest mb-6 text-center leading-tight">{member.company}</p>

                    {/* 🚀 4 Icons (Call, WhatsApp, Facebook, Website) */}
                    <div className="flex justify-center gap-4 w-full">

                        {/* Call Icon */}
                        <a href={`tel:${member.phone}`} className="w-10 h-10 rounded-full bg-surface-blue-50 text-ink-blue-700 flex items-center justify-center hover:bg-action-blue-600 hover:text-white transition shadow-sm" title="Call">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                        </a>

                        {/* WhatsApp Icon */}
                        <a href={`https://wa.me/${member.whatsapp}`} target="_blank" className="w-10 h-10 rounded-full bg-surface-green-50 text-ink-green-700 flex items-center justify-center hover:bg-action-green-600 hover:text-white transition shadow-sm" title="WhatsApp">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        </a>

                        {/* Facebook Icon */}
                        <a href={member.fbLink || "#"} target="_blank" className="w-10 h-10 rounded-full bg-surface-indigo-50 text-ink-indigo-600 flex items-center justify-center hover:bg-action-indigo-600 hover:text-white transition shadow-sm" title="Facebook">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"/></svg>
                        </a>

                        {/* Website Icon */}
                        <a href={member.website || "#"} target={member.website?.startsWith('http') ? "_blank" : "_self"} className="w-10 h-10 rounded-full bg-surface-slate-100 text-ink-slate-600 flex items-center justify-center hover:bg-slate-800 hover:text-white transition shadow-sm" title="Website Profile">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
                        </a>

                    </div>
                </div>
            ))}
        </div>
      </section>

      {/* Google Map Section */}
      <section className="py-20 bg-surface-slate-100">
        <div className="max-w-7xl mx-auto px-6 mb-8 text-center">
            <h2 className="text-3xl font-bold text-ink-slate-900 mb-2">Visit Our Office</h2>
            <p className="text-ink-slate-600">AL WAFI INTERNATIONAL, Ka-9 Kuratoli Rd, Dhaka 1229</p>
        </div>
        <div className="w-full h-[500px] md:h-[600px] shadow-inner border-y border-line-slate-200">
            <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3650.582336336756!2d90.41724597602324!3d23.82400938695662!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755c65e7c7c3b2f%3A0x6b7b2c2c2c2c2c2c!2sKa-9%20Kuratoli%20Rd%2C%20Dhaka%201229!5e0!3m2!1sen!2sbd!4v1709123456789!5m2!1sen!2sbd"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen={true}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="filter grayscale hover:grayscale-0 transition duration-500"
            >
            </iframe>
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}
