import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

// ─── In-Memory Mock Database ────────────────────────────────────────────────
// These module-level variables persist in memory while the Next.js dev server is running.
interface SessionStore {
  id: string;
  student_id: string;
  concept_id: string;
  status: string;
  strike_number: number;
  session_history: any[];
  scores_metadata: any[];
  thinking_style: string | null;
  emotion_state: string | null;
  final_score: number | null;
  score_details: any | null;
  created_at: string;
  completed_at: string | null;
  updated_at: string;
}

interface CheckpointStore {
  id: string;
  concept_id: string;
  user_id: string;
  percentage_watched: number;
  created_at: string;
}

const sessions: Map<string, SessionStore> = new Map();
const checkpoints: Map<string, CheckpointStore> = new Map();

// Helper to load the real concept file for metadata and rubric chunks
function getLocalConcept(conceptId: string) {
  try {
    const filePath = path.resolve(process.cwd(), `content/concepts/${conceptId}.json`);
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error(`[SupabaseMock] Failed to read concept file for ${conceptId}:`, err);
  }
  return null;
}

// ─── CORS Helper ────────────────────────────────────────────────────────────
function handleCors(response: NextResponse) {
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("Access-Control-Allow-Headers", "*");
  response.headers.set("Access-Control-Allow-Methods", "*");
  return response;
}

export async function OPTIONS() {
  return handleCors(NextResponse.json({}, { status: 200 }));
}

// ─── GET Requests (Auth & DB SELECT) ──────────────────────────────────────────
export async function GET(request: NextRequest, context: { params: Promise<{ path?: string[] }> }) {
  const { path: routePath } = await context.params;
  const subPaths = routePath || [];
  const fullPath = subPaths.join("/");

  console.log(`[SupabaseMock] GET /${fullPath}`);

  // 1. Auth Get User
  if (fullPath === "auth/v1/user") {
    return handleCors(
      NextResponse.json({
        id: "mock-user-id-1234",
        email: "student@aethered.com",
        role: "authenticated",
        aud: "authenticated",
        app_metadata: {},
        user_metadata: {},
        created_at: new Date().toISOString(),
      })
    );
  }

  // 2. Database SELECT queries (rest/v1/*)
  if (fullPath.startsWith("rest/v1/")) {
    const table = fullPath.replace("rest/v1/", "");
    const searchParams = request.nextUrl.searchParams;

    // A. Concepts Select
    if (table === "concepts") {
      const conceptId = searchParams.get("concept_id")?.replace("eq.", "") || "gradient_descent";
      const localConcept = getLocalConcept(conceptId);

      const conceptRow = {
        concept_id: conceptId,
        name: localConcept?.name || "Gradient Descent",
        cluster: localConcept?.cluster || "Optimization",
        difficulty: localConcept?.difficulty || 3,
        prerequisite_ids: localConcept?.prerequisite_ids || [],
      };

      // Check if it's querying a single concept
      const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
      return handleCors(NextResponse.json(isSingle ? conceptRow : [conceptRow]));
    }

    // B. Content Chunks (usually queried for scoring rubric)
    if (table === "content_chunks") {
      const conceptId = searchParams.get("concept_id")?.replace("eq.", "") || "gradient_descent";
      const layerType = searchParams.get("layer_type")?.replace("eq.", "") || "rubric";
      const localConcept = getLocalConcept(conceptId);

      let content = "Evaluate understanding depth as wrong, surface, conceptual, or principled.";
      if (layerType === "rubric" && localConcept?.rubric) {
        content = `Wrong: ${localConcept.rubric.wrong || ""}\nSurface: ${localConcept.rubric.surface || ""}\nConceptual: ${localConcept.rubric.conceptual || ""}\nPrincipled: ${localConcept.rubric.principled || ""}`;
      }

      const chunkRow = {
        concept_id: conceptId,
        layer_type: layerType,
        content: content,
      };

      const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
      return handleCors(NextResponse.json(isSingle ? chunkRow : [chunkRow]));
    }

    // C. Student Model Select
    if (table === "student_model") {
      // Mock basic mastery maps
      const mockModel = [
        {
          concept_id: "gradient_descent",
          mastery_probability: 0.75,
          thinking_style: "analogy",
          viva_count: 2,
          review_due_at: new Date(Date.now() + 86400 * 1000 * 3).toISOString(), // 3 days in future
        },
      ];
      return handleCors(NextResponse.json(mockModel));
    }

    // D. Video Checkpoints Select
    if (table === "video_checkpoints") {
      const conceptId = searchParams.get("concept_id")?.replace("eq.", "");
      const list = Array.from(checkpoints.values()).filter((c) => !conceptId || c.concept_id === conceptId);
      
      const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
      if (isSingle) {
        return handleCors(NextResponse.json(list[0] || null, { status: list[0] ? 200 : 404 }));
      }
      return handleCors(NextResponse.json(list));
    }

    // E. Viva Sessions Select
    if (table === "viva_sessions") {
      const sessionId = searchParams.get("id")?.replace("eq.", "");
      
      if (sessionId) {
        const session = sessions.get(sessionId);
        if (session) {
          const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
          return handleCors(NextResponse.json(isSingle ? session : [session]));
        }
        return handleCors(NextResponse.json({ error: "Session not found" }, { status: 404 }));
      }

      // Return recent sessions
      const list = Array.from(sessions.values());
      return handleCors(NextResponse.json(list));
    }
  }

  return handleCors(NextResponse.json({ error: "Path not found" }, { status: 404 }));
}

// ─── POST Requests (Auth SignUp/Login & DB INSERT) ─────────────────────────────
export async function POST(request: NextRequest, context: { params: Promise<{ path?: string[] }> }) {
  const { path: routePath } = await context.params;
  const subPaths = routePath || [];
  const fullPath = subPaths.join("/");

  console.log(`[SupabaseMock] POST /${fullPath}`);

  // 1. Auth SignUp / SignIn
  if (fullPath === "auth/v1/signup" || fullPath === "auth/v1/token") {
    const userPayload = {
      id: "mock-user-id-1234",
      email: "student@aethered.com",
      role: "authenticated",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    };

    const mockJwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInN1YiI6Im1vY2stdXNlci1pZC0xMjM0IiwiZW1haWwiOiJzdHVkZW50QGFldGhlcmVkLmNvbSIsInJvbGUiOiJhdXRoZW50aWNhdGVkIiwiYXVkIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MjA5NjgzNjkzNX0.mocksignature";

    return handleCors(
      NextResponse.json({
        access_token: mockJwt,
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "mock-jwt-token-refresh",
        user: userPayload,
        session: {
          access_token: mockJwt,
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: "mock-jwt-token-refresh",
          user: userPayload,
        },
      })
    );
  }

  // 2. Auth Logout
  if (fullPath === "auth/v1/logout") {
    return handleCors(NextResponse.json({}, { status: 200 }));
  }

  // 3. Database INSERT queries (rest/v1/*)
  if (fullPath.startsWith("rest/v1/")) {
    const table = fullPath.replace("rest/v1/", "");
    const body = await request.json();

    // A. Viva Sessions Insert
    if (table === "viva_sessions") {
      const sessionId = `session-${Math.random().toString(36).substr(2, 9)}`;
      const newSession: SessionStore = {
        id: sessionId,
        student_id: body.student_id || "mock-user-id-1234",
        concept_id: body.concept_id,
        status: body.status || "active",
        strike_number: body.strike_number || 0,
        session_history: body.session_history || [],
        scores_metadata: body.scores_metadata || [],
        thinking_style: body.thinking_style || null,
        emotion_state: body.emotion_state || null,
        final_score: null,
        score_details: null,
        created_at: new Date().toISOString(),
        completed_at: null,
        updated_at: new Date().toISOString(),
      };

      sessions.set(sessionId, newSession);
      console.log(`[SupabaseMock] Created session ${sessionId}`);

      const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
      return handleCors(NextResponse.json(isSingle ? newSession : [newSession], { status: 201 }));
    }

    // B. Video Checkpoints Insert
    if (table === "video_checkpoints") {
      const key = `${body.user_id}-${body.concept_id}`;
      const checkpoint: CheckpointStore = {
        id: `chk-${Math.random().toString(36).substr(2, 9)}`,
        concept_id: body.concept_id,
        user_id: body.user_id || "mock-user-id-1234",
        percentage_watched: body.percentage_watched,
        created_at: new Date().toISOString(),
      };

      checkpoints.set(key, checkpoint);
      console.log(`[SupabaseMock] Saved checkpoint ${key} -> ${body.percentage_watched}%`);

      const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
      return handleCors(NextResponse.json(isSingle ? checkpoint : [checkpoint], { status: 201 }));
    }
  }

  return handleCors(NextResponse.json({ error: "Path not found" }, { status: 404 }));
}

// ─── PATCH Requests (DB UPDATE) ────────────────────────────────────────────────
export async function PATCH(request: NextRequest, context: { params: Promise<{ path?: string[] }> }) {
  const { path: routePath } = await context.params;
  const subPaths = routePath || [];
  const fullPath = subPaths.join("/");

  console.log(`[SupabaseMock] PATCH /${fullPath}`);

  if (fullPath.startsWith("rest/v1/")) {
    const table = fullPath.replace("rest/v1/", "");
    const body = await request.json();
    const searchParams = request.nextUrl.searchParams;

    // A. Update Viva Sessions
    if (table === "viva_sessions") {
      const sessionId = searchParams.get("id")?.replace("eq.", "");
      if (sessionId && sessions.has(sessionId)) {
        const session = sessions.get(sessionId)!;
        const updatedSession = {
          ...session,
          ...body,
          updated_at: new Date().toISOString(),
        };
        sessions.set(sessionId, updatedSession);
        console.log(`[SupabaseMock] Updated session ${sessionId}:`, body);

        const isSingle = request.headers.get("Accept")?.includes("vnd.pgrst.object");
        return handleCors(NextResponse.json(isSingle ? updatedSession : [updatedSession]));
      }
      return handleCors(NextResponse.json({ error: "Session not found" }, { status: 404 }));
    }
  }

  return handleCors(NextResponse.json({ error: "Path not found" }, { status: 404 }));
}
