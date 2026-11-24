'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import WorkspaceSessionBoundary from '@/components/auth/WorkspaceSessionBoundary'
import {StaffCallingHost} from '@/components/live-chat/StaffCallingHost'

export default function Providers({ children, allowThawabetCalling = false, allowMedicalOperationsFixture = false }: {
  children: React.ReactNode;
  allowThawabetCalling?: boolean;
  allowMedicalOperationsFixture?: boolean;
}) {
  // Next.js এ প্রতি রিকোয়েস্টে যাতে নতুন ক্লায়েন্ট তৈরি না হয়, তাই useState ব্যবহার করা হয়
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        // ডাটা ১ মিনিটের জন্য 'fresh' থাকবে, এর মধ্যে ডাটাবেজ কল হবে না
        staleTime: 60 * 1000, 
      },
    },
  }))

  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceSessionBoundary allowMedicalOperationsFixture={allowMedicalOperationsFixture}>
        <StaffCallingHost allowThawabetCalling={allowThawabetCalling}>{children}</StaffCallingHost>
      </WorkspaceSessionBoundary>
    </QueryClientProvider>
  )
}
