import type { Metadata } from 'next';
import { workspaceOrigin } from '@/lib/security/workspace-origin';
import { brandSocialImage } from '@/lib/branding/brand-assets';

const title = 'PROBASH LINK | বিদেশে কাজ ও এজেন্সির তথ্য';
const description = 'দেশ, কাজের ধরন ও সহযোগী এজেন্সির পরিচয় দেখুন। নির্বাচিত তথ্য নিয়ে PROBASH LINK-এর কেন্দ্রীয় WhatsApp-এ আলোচনার প্রস্তুতি নিন।';

export const marketMetadata: Metadata = {
  metadataBase: new URL(workspaceOrigin),
  title: { absolute: title, template: '%s | PROBASH LINK' },
  description,
  applicationName: 'PROBASH LINK',
  keywords: ['PROBASH LINK', 'বিদেশে কাজ', 'এজেন্সির তথ্য'],
  authors: [{ name: 'PROBASH LINK' }],
  alternates: { canonical: null },
  openGraph: { type: 'website', siteName: 'PROBASH LINK', title, description, locale: 'bn_BD', images: [brandSocialImage] },
  twitter: { card: 'summary_large_image', title, description, images: [brandSocialImage] },
  robots: { index: false, follow: false },
};
