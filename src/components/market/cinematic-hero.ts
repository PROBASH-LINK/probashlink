/** Homepage imagery only. No catalogue, availability or service-routing authority. */
export const HERO_SLIDE_INTERVAL_MS=4000;
export type HeroSlide={id:string;src:string;position:string;label:{bn:string;en:string};alt:{bn:string;en:string}};
export const cinematicHeroSlides:readonly HeroSlide[]=[
 {id:'recruitment',src:'/images/aurora-elite/hero/hero-recruitment.webp',position:'72% center',label:{bn:'বিদেশে নিয়োগ ও ওয়ার্ক পারমিট',en:'Overseas Recruitment & Work Permit'},alt:{bn:'বিমানবন্দরে পাসপোর্ট হাতে একজন যাত্রী',en:'A traveller with a passport at an airport terminal'}},
 {id:'travel',src:'/images/aurora-elite/hero/hero-agency-planning.webp',position:'72% center',label:{bn:'ভ্রমণ ও বিলাসবহুল ট্যুর',en:'Travel & Luxury Tours'},alt:{bn:'ভ্রমণ পরিকল্পনা নিয়ে এজেন্সির পরামর্শসভা',en:'Travellers and advisers review plans together'}},
 {id:'mobility',src:'/images/aurora-elite/hero/hero-skilled-workers.webp',position:'72% center',label:{bn:'বিশ্বজুড়ে যাত্রা ও বিমান টিকিট',en:'Global Mobility & Air Tickets'},alt:{bn:'বিমানবন্দরে বিভিন্ন পেশার কর্মী',en:'Workers from several professions at an airport'}},
 {id:'pilgrimage',src:'/images/aurora-elite/hero/hero-hajj-umrah.webp',position:'72% center',label:{bn:'হজ ও উমরাহ',en:'Hajj & Umrah'},alt:{bn:'মক্কায় কাবার সামনে তীর্থযাত্রী',en:'Pilgrims facing the Kaaba in Makkah'}},
];

/** One timer, restarted only when eligible; hidden tabs never accumulate advances. */
export function startHeroAutoplay(advance:()=>void,host:Pick<Window,'matchMedia'|'setInterval'|'clearInterval'>=window,doc:Pick<Document,'visibilityState'|'addEventListener'|'removeEventListener'>=document){
 const preference=host.matchMedia('(prefers-reduced-motion: reduce)');
 let timer:ReturnType<Window['setInterval']>|undefined;
 const clear=()=>{if(timer!==undefined){host.clearInterval(timer);timer=undefined;}};
 const sync=()=>{clear();if(doc.visibilityState==='visible'&&!preference.matches)timer=host.setInterval(advance,HERO_SLIDE_INTERVAL_MS);};
 doc.addEventListener('visibilitychange',sync);preference.addEventListener('change',sync);sync();
 return ()=>{clear();doc.removeEventListener('visibilitychange',sync);preference.removeEventListener('change',sync);};
}
