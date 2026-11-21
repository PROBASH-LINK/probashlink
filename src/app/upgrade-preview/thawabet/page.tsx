import BrandLogo from '@/components/branding/BrandLogo';
import {notFound} from 'next/navigation';
import Link from 'next/link';
import {ArrowUpRight,MessageCircle,FileCheck2,BriefcaseBusiness,Plane} from 'lucide-react';
import styles from './thawabet.module.css';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Thawabet Recruiting Agency | RL-1439'},robots:{index:false,follow:false}};
export default function Page(){
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated')notFound();
 const whatsapp='https://wa.me/8801977742644?text='+encodeURIComponent('আসসালামু আলাইকুম। Thawabet-এর চাকরি ও আবেদন সম্পর্কে জানতে চাই।');
 return <main className={styles.page}><div className={styles.preview}>Design preview · thawabetra.com</div>
  <header><a href="#home" className={styles.brand}><span>TR</span><div>THAWABET<small>RECRUITING AGENCY · RL-1439</small></div></a><nav><a href="#services">Services</a><a href="#contact">Contact</a><Link href="/upgrade-preview/companies">Workspace preview <ArrowUpRight size={14}/></Link></nav></header>
  <section id="home" className={styles.hero}><div><span className={styles.eyebrow}>YOUR NEXT CHAPTER STARTS HERE</span><h1>বিদেশে কর্মজীবনের পথে,<br/><em>আপনার পাশে Thawabet।</em></h1><p>সৌদি আরবে চাকরি, প্রয়োজনীয় কাগজপত্র ও আবেদন প্রক্রিয়া সম্পর্কে আমাদের প্রতিনিধির সঙ্গে কথা বলুন।</p><a className={styles.primary} href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={20}/>WhatsApp-এ কথা বলুন <ArrowUpRight size={18}/></a><small className={styles.phone}>+880 1977-742644</small></div><aside><span className={styles.orbit}><Plane size={62}/></span><p>A clear path.<br/><strong>A new beginning.</strong></p><span className={styles.license}>THAWABET · RL-1439</span></aside></section>
  <section id="services" className={styles.services}><span className={styles.eyebrow}>HOW WE HELP</span><h2>প্রথম যোগাযোগ থেকে পরবর্তী পদক্ষেপ</h2><div className={styles.cards}><article><BriefcaseBusiness/><h3>চাকরির তথ্য</h3><p>আপনার আগ্রহ ও অভিজ্ঞতা অনুযায়ী বর্তমান সুযোগ সম্পর্কে জানুন।</p></article><article><FileCheck2/><h3>আবেদনের প্রস্তুতি</h3><p>প্রয়োজনীয় কাগজপত্র ও আবেদন প্রক্রিয়া বুঝে পরবর্তী পদক্ষেপ নিন।</p></article><article><MessageCircle/><h3>প্রতিনিধির সহায়তা</h3><p>WhatsApp-এ যোগাযোগ করুন এবং আপনার প্রশ্নের উত্তর নিন।</p></article></div></section>
  <footer id="contact"><div><h2>Thawabet Recruiting Agency</h2><p>RL-1439</p><address>30, Purana Paltan Lane, Gulf Tower, 3rd Floor,<br/>Paltan, Dhaka-1000</address></div><div><h3>Contact</h3><a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp · +880 1977-742644</a><p>thawabetra.com</p></div><Link href="/" aria-label="PROBASH LINK home"><BrandLogo surface="footer" theme="dark" decorative/></Link></footer>
 </main>;
}
