import { MetadataRoute } from 'next'
 
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow:['/admin', '/central', '/agency-admin', '/staff-dashboard', '/marketing-dashboard', '/agency-invitations', '/api/', '/management/', '/agent/dashboard/', '/agent/login/'], // ড্যাশবোর্ড যেন গুগলে না আসে
    },
    sitemap: 'https://alislahint.com/sitemap.xml', // আপনার ডোমেইনের সাইটম্যাপ লিংক
  }
}