/**
 * supabaseClient.ts
 * ------------------
 * Shared Supabase client instances for the entire application.
 *
 * Two clients are exported:
 *   - supabaseAnon:  Uses the anon key. Safe for frontend / API routes.
 *                    Respects Row Level Security (RLS) policies.
 *   - supabaseAdmin: Uses the service role key. Bypasses RLS entirely.
 *                    ONLY for server-side scripts (ingestion, migrations).
 *                    NEVER expose this to the frontend.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!supabaseUrl) {
  console.warn(
    "supabaseClient: NEXT_PUBLIC_SUPABASE_URL is not set. Supabase calls will fail."
  );
}

/**
 * Public client — uses the anon key.
 * Use this in API routes, components, and anywhere that should
 * respect Row Level Security.
 */
export const supabaseAnon: SupabaseClient = createClient(
  supabaseUrl,
  supabaseAnonKey
);

export const supabase = supabaseAnon;

/**
 * Admin client — uses the service role key.
 * Use this ONLY in server-side scripts (e.g. ingestion, seeding).
 * This bypasses all RLS policies.
 */
export const supabaseAdmin: SupabaseClient = createClient(
  supabaseUrl,
  supabaseServiceRoleKey || supabaseAnonKey
);
