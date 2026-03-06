import { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://alislahint.com' // আপনার মেইন ডোমেইন

  return [
    // ১. হোমপেজ
    {
      url: `${baseUrl}`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },

    // ২. কোম্পানি সম্পর্কিত পেজ
    {
      url: `${baseUrl}/company/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/company/reviews`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/company/careers`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },

    // ৩. সার্ভিস ও কান্ট্রি পেজ
    {
      url: `${baseUrl}/services/middleeast`, // সৌদি আরব, কাতার ইত্যাদি
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/services/europe`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/services/asia`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },

    // ৪. অ্যাপ্লাই পেজ (আপডেট করা হয়েছে) 👇
    {
      url: `${baseUrl}/apply`, // জেনারেল অ্যাপ্লাই
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0, // এটি সবচেয়ে গুরুত্বপূর্ণ পেজ
    },
    {
      url: `${baseUrl}/paid/apply`, // পেইড অ্যাপ্লাই
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
  ]
}