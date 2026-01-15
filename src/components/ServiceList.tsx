// components/ServiceList.tsx
'use client' // ১. এটা মাস্ট! কারণ আমরা হুক ব্যবহার করছি

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/utils/supabase/client'

// টাইপ ডিফাইন করা (আপনার টেবিলের কলাম অনুযায়ী পরিবর্তন করবেন)
type Service = {
  id: number
  title: string
  description: string
}

export default function ServiceList() {
  const supabase = createClient()

  // ২. useQuery দিয়ে ডাটা ফেচিং
  const { data, isLoading, error } = useQuery({
    queryKey: ['services'], // এই ইউনিক নাম দিয়ে ডাটা ক্যাশ হবে
    
    queryFn: async () => {
      // ৩. সুপাবেজ থেকে ডাটা কল
      const { data, error } = await supabase
        .from('services') // ⚠️ আপনার ডাটাবেজের সঠিক টেবিল নাম এখানে দিন
        .select('*') 
        // টিপস: সব কলাম না লাগলে .select('id, title') এভাবে দিন, আরো ফাস্ট হবে
      
      if (error) {
        throw new Error(error.message)
      }
      return data as Service[]
    },
    
    // ৪. ক্যাশিং কনফিগারেশন (অপশনাল, কারণ গ্লোবাল প্রোভাইডারে ডিফল্ট দেওয়া আছে)
    // staleTime: 1000 * 60 * 5, // ৫ মিনিট পর্যন্ত ফ্রেশ থাকবে
  })

  // ৫. লোডিং স্টেট হ্যান্ডেল করা
  if (isLoading) {
    return <div className="p-4 text-center">Loading data...</div>
  }

  // ৬. এরর হ্যান্ডেল করা
  if (error) {
    return <div className="text-red-500">Error: {error.message}</div>
  }

  // ৭. ডাটা দেখানো (UI)
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {data?.map((service) => (
        <div key={service.id} className="border p-4 rounded shadow-sm hover:shadow-md transition">
          <h3 className="font-bold text-lg">{service.title}</h3>
          <p className="text-gray-600 mt-2">{service.description}</p>
        </div>
      ))}
    </div>
  )
}