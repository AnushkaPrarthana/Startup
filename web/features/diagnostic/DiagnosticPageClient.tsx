'use client';

// Client boundary for the diagnostic page.
// 'use client' must be at the very top of the module — Next.js forbids it
// mid-file inside the server component (page.tsx), which imports this.

import DiagnosticChat from '@/web/features/diagnostic/DiagnosticChat';
import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { DiagnosticResult } from '@/packages/diagnostic-scoring';

// ─── Sign Out Button ─────────────────────────────────────────────────────────
// Exported separately so page.tsx can place it anywhere in the layout.

export function SignOutButton() {
  async function handleSignOut() {
    const supabase = createClientComponentClient();
    await supabase.auth.signOut();
    window.location.href = '/login';
  }

  return (
    <button
      onClick={handleSignOut}
      className="text-sm text-gray-500 hover:text-red-500 transition font-medium"
    >
      Sign out
    </button>
  );
}

export default function DiagnosticPageClient() {
  const router = useRouter();

  async function handleComplete(result: DiagnosticResult) {
    // 1. Stash the result for the results page (no extra fetch needed).
    sessionStorage.setItem(
      'diagnostic_result',
      JSON.stringify({
        ...result,
        completedAt: new Date().toISOString(),
      })
    );

    // 2. Persist server-side. student_model's client INSERT/UPDATE RLS policies
    //    were revoked (migration 008) — the write MUST go through this route,
    //    which uses the service-role admin client. We await it so the
    //    diagnostic_complete flag is committed before we navigate; otherwise
    //    middleware would bounce the student straight back here.
    try {
      const res = await fetch('/api/diagnostic/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thinkingStyle: result.thinkingStyle,
          assignedTrack: result.assignedTrack,
          knowledgeTier: result.knowledgeTier,
          startingModule: result.startingModule,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        console.error('[Diagnostic] Save failed:', data.error ?? res.status);
      }
    } catch (err) {
      console.error('[Diagnostic] Failed to save result:', err);
    }

    // 3. On to the reveal.
    router.push('/diagnostic/results');
  }

  return <DiagnosticChat onComplete={handleComplete} />;
}
