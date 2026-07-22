import { NextRequest } from "next/server";
import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { generateSignedUrl } from "@/lib/video/bunnyStream";

export async function GET(request: NextRequest) {
  try {
    // 1. Get conceptId and optional variant from query params
    const { searchParams } = new URL(request.url);
    const conceptId = searchParams.get("conceptId");
    const variant = searchParams.get("variant"); // 'analogy_first' or 'math_first'

    if (!conceptId) {
      return Response.json(
        { error: "conceptId is required" },
        { status: 400 }
      );
    }

    // 2. Check authentication
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 3. Get user IP
    const userIp = request.headers.get("x-forwarded-for") || "0.0.0.0";

    // 4. Generate the embed URL. Real (signed Bunny iframe) when a video GUID
    //    is configured for this concept; mock placeholder otherwise.
    const result = await generateSignedUrl(conceptId, userIp, variant);

    return Response.json(result);
  } catch (error) {
    console.error("signed-url error:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
