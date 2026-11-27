import BrandLogo from '@/components/branding/BrandLogo';
import s from '@/components/market/support.module.css';

export default function Loading() {
  return <div className="mk-wrap pl-section" role="status"><p className={`pl-empty ${s.state}`}><BrandLogo mode="mark" decorative/> তথ্য লোড হচ্ছে… / Loading…</p></div>;
}
