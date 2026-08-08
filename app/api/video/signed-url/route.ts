import { NextRequest } from "next/server";
import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { generateSignedUrl } from "@/server/integrations/bunny.client";
import { AuthError, toErrorResponse } from "@/server/errors";
import { parseQuery } from "@/server/validators/parseRequest";
import { SignedUrlQuerySchema } from "@/server/validators/video.validator";

export async function GET(request: NextRequest) {
  try {
    // 1. Validate query params at the edge (§5.2).
    //    `variant` is optional — 'analogy_first' or 'math_first'.
    const { conceptId, variant } = parseQuery(
      request,
      SignedUrlQuerySchema,
      "conceptId is required"
    );

    // 2. Check authentication
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      throw new AuthError();
    }

    // 3. Get user IP
    const userIp = request.headers.get("x-forwarded-for") || "0.0.0.0";

    // 4. Generate the embed URL. Real (signed Bunny iframe) when a video GUID
    //    is configured for this concept; mock placeholder otherwise.
    const result = await generateSignedUrl(conceptId, userIp, variant ?? null);

    return Response.json(result);
  } catch (error) {
    return toErrorResponse(error, "GET /api/video/signed-url");
  }
}
