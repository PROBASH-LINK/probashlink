import { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://alislahint.com' // আপনার ডোমেইন
  
  return[
    {
      url: `${baseUrl}`, // হোমপেজ
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 1, // হোমপেজের গুরুত্ব সবচেয়ে বেশি
    },
    {
      url: `${baseUrl}/company/about`, // About পেজ
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/company/services`, // Services পেজ (যদি থাকে)
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    // আপনার আরও পেজ থাকলে (যেমন Contact) একইভাবে এখানে যুক্ত করবেন
  ]
}