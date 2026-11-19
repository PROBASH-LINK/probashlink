'use client';

import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {useState, type ReactNode} from 'react';

export default function FinanceQueryProvider({children}: {children: ReactNode}) {
  const [client] = useState(() => new QueryClient({defaultOptions: {queries: {gcTime: 0}}}));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
