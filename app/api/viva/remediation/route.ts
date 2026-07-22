import { NextRequest } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { loadRemediationMap } from '@/lib/viva/remediationLoader';

/**
 * GET /api/viva/remediation?conceptId=module_2_viva
 *
 * Returns the per-question adaptive-remediation map (question_id →
 * { video, alternate_analogy, research_paper }) authored in the concept file.
 * The results screen uses this to show the RIGHT next step per question based
 * on the student's answer quality (rewatch / alternate analogy / paper).
 */
export async function GET(request: NextRequest) {
  try {
    const conceptId = request.nextUrl.searchParams.get('conceptId');
    if (!conceptId) {
      return Response.json({ error: 'conceptId is required' }, { status: 400 });
    }

    // Auth: remediation is student-facing content, so require a session.
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const remediation = await loadRemediationMap(conceptId);
    return Response.json({ conceptId, remediation }, { status: 200 });
  } catch (err) {
    console.error('[GET /api/viva/remediation] Unexpected error:', err);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
