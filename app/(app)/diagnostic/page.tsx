// app/diagnostic/page.tsx — Server Component
//
// NOTE: 'use client' cannot appear in this file.
// Next.js requires the directive to be at the very top of a module.
// If it appeared here (even mid-file), Next.js would mark the entire
// module as a client component, causing next/headers to throw a build error.
//
// The client boundary lives in DiagnosticPageClient.tsx which is imported
// below. Next.js sees that import as a client boundary and handles the
// server/client split automatically.

import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import DiagnosticPageClient, { SignOutButton } from '@/web/features/diagnostic/DiagnosticPageClient';

export default async function DiagnosticPage() {
  // Step 1: Auth check — redirect to login if no active session
  // Next.js 16 made cookies() async — must await before passing to supabase client.
  // Cast needed because @supabase/auth-helpers-nextjs types still expect the old
  // synchronous ReadonlyRequestCookies shape, not the new Promise-wrapped one.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cookieStore = await (cookies as any)();
  const supabase = createServerComponentClient({ cookies: () => cookieStore });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) redirect('/login');

  // Step 2: Check if diagnostic already complete — skip if student is done
  const { data: studentModel } = await supabase
    .from('student_model')
    .select('diagnostic_complete, thinking_style')
    .eq('user_id', session.user.id)
    .eq('diagnostic_complete', true)
    .limit(1)
    .maybeSingle();

  if (studentModel?.diagnostic_complete) redirect('/dashboard');

  // Step 3: Render layout
  return (
    <main className="min-h-screen bg-gray-50">

      {/* Header bar */}
      <div className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <span className="font-bold text-gray-900 text-lg">AetherED</span>
          <SignOutButton />
        </div>
      </div>

      {/* Progress indicator */}
      <div className="max-w-2xl mx-auto px-4 pt-8 pb-4">
        <p className="text-xs text-gray-400 text-center uppercase tracking-wider">
          Step 1 of 1 — Learning Style Diagnostic
        </p>
      </div>

      {/* Main content — client boundary starts inside DiagnosticPageClient */}
      <div className="max-w-2xl mx-auto px-4 pb-12">
        <DiagnosticPageClient />
      </div>

    </main>
  );
}
