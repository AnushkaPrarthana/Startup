import { NextRequest } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { loadRemediationMap } from '@/server/services/viva/remediation-loader.service';
import { AuthError, toErrorResponse } from '@/server/errors';
import { parseQuery } from '@/server/validators/parseRequest';
import { RemediationQuerySchema } from '@/server/validators/viva.validator';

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
    const { conceptId } = parseQuery(
      request,
      RemediationQuerySchema,
      'conceptId is required'
    );

    // Auth: remediation is student-facing content, so require a session.
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      throw new AuthError();
    }

    const remediation = await loadRemediationMap(conceptId);
    return Response.json({ conceptId, remediation }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err, 'GET /api/viva/remediation');
  }
}
