/** Presentation-only artwork. Catalogue publication, IDs, labels and routes remain authoritative. */
const root='/market/enterprise-v2/';
export const heroArtwork={desktop:root+'hero-desktop-v2.webp',mobile:root+'hero-mobile-v2.webp'} as const;
const destinations:Record<string,string>={
  'saudi-arabia':'saudi-arabia','qatar':'qatar','uae':'uae','malaysia':'malaysia',
};
const sectors:Record<string,string>={
  construction:'construction',electrical:'construction',maintenance:'construction',
  'factory-worker':'industry','warehouse-worker':'industry',logistics:'industry',
  driving:'driving',hospitality:'hospitality',support:'hospitality','service-sector':'hospitality',
  'super-shop':'retail','coffee-shop-worker':'cafe','plantation-worker':'plantation','petrol-pump':'fuel',
};
export function destinationArtwork(id:string,fallback:string):string{
  return Object.hasOwn(destinations,id)?root+destinations[id]+'-v2.webp':fallback;
}
export function jobArtwork(id:string,fallback:string):string{
  if(id.startsWith('food-delivery-'))return root+'driving-v2.webp';
  return Object.hasOwn(sectors,id)?root+sectors[id]+'-v2.webp':fallback;
}
