import {Hind_Siliguri,Plus_Jakarta_Sans,Outfit} from 'next/font/google';

// The reference dashboard uses Hind Siliguri for Bengali UI and Outfit for data.
// next/font serves these files locally; company pages do not call a font CDN.
const bangla=Hind_Siliguri({subsets:['bengali','latin'],weight:['400','500','600','700'],display:'swap',variable:'--font-mahmuda-bangla'});
const latin=Plus_Jakarta_Sans({subsets:['latin'],display:'swap',variable:'--font-mahmuda-latin'});
const numbers=Outfit({subsets:['latin'],display:'swap',variable:'--font-mahmuda-numeric'});
export const mahmudaDashboardFontClass=`${bangla.variable} ${latin.variable} ${numbers.variable}`;
