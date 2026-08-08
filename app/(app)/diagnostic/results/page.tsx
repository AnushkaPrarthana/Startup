// app/diagnostic/results/page.tsx — Server Component (auth guard)
//
// 'use client' must not appear here — next/headers requires a server module.
// The client boundary lives in ResultsPageClient.tsx.

import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import ResultsPageClient from '@/web/features/diagnostic/ResultsPageClient';

export default async function DiagnosticResultsPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cookieStore = await (cookies as any)();
  const supabase = createServerComponentClient({ cookies: () => cookieStore });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) redirect('/login');

  return (
    <main className="min-h-screen bg-gray-50">
      <ResultsPageClient />
    </main>
  );
}
