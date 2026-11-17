import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/utils/supabase/client'

// --- ১. Countries (যেটা খুব একটা পরিবর্তন হয় না) ---
export const useCountries = () => {
  return useQuery({
    queryKey: ['countries'],
    queryFn: async () => {
      const supabase = await createClient()
      const { data, error } = await supabase.from('countries').select('*').order('name')
      if (error) throw new Error(error.message)
      return data
    },
    staleTime: 1000 * 60 * 60 * 24, // ২৪ ঘন্টা ক্যাশ থাকবে
  })
}

// --- ২. Work Categories (কাজের ক্যাটাগরি) ---
export const useWorkCategories = () => {
  return useQuery({
    queryKey: ['work_categories'],
    queryFn: async () => {
      const supabase = await createClient()
      const { data, error } = await supabase.from('work_categories').select('*')
      if (error) throw new Error(error.message)
      return data
    },
    staleTime: 1000 * 60 * 60, // ১ ঘন্টা ক্যাশ
  })
}

// --- ৩. Staff List (স্টাফ লিস্ট) ---
export const useStaffList = () => {
  return useQuery({
    queryKey: ['staff_list'],
    queryFn: async () => {
      const supabase = await createClient()
      const { data, error } = await supabase.from('staff_list').select('*')
      if (error) throw new Error(error.message)
      return data
    },
    staleTime: 1000 * 60 * 10, // ১০ মিনিট ক্যাশ
  })
}

// --- ৪. Interview List (এটা ঘন ঘন আপডেট হতে পারে) ---
export const useInterviewList = () => {
  return useQuery({
    queryKey: ['interview_list'],
    queryFn: async () => {
      const supabase = await createClient()
      const { data, error } = await supabase.from('interview_list').select('*').order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return data
    },
    staleTime: 1000 * 60 * 1, // ১ মিনিট ক্যাশ (দ্রুত আপডেটের জন্য)
  })
}

// --- ৫. Leads (লিডস - রিয়েল টাইমে দরকার হতে পারে) ---
export const useLeads = () => {
  return useQuery({
    queryKey: ['leads'],
    queryFn: async () => {
      const supabase = await createClient()
      const { data, error } = await supabase.from('leads').select('*')
      if (error) throw new Error(error.message)
      return data
    },
    staleTime: 1000 * 30, // ৩০ সেকেন্ড ক্যাশ
  })
}

// --- ৬. Passport List (সেন্সিটিভ ডাটা) ---
export const usePassportList = () => {
  return useQuery({
    queryKey: ['passport_list'],
    queryFn: async () => {
      const supabase = await createClient()
      const { data, error } = await supabase.from('passport_list').select('*')
      if (error) throw new Error(error.message)
      return data
    },
    staleTime: 1000 * 60 * 5, // ৫ মিনিট
  })
}
