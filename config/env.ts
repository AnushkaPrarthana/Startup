// config/env.ts
//
// Single source of truth for environment configuration (Guidelines §5.4).
//
// STATUS: scaffold. Nothing imports this yet — it is the designated home for
// TECH_DEBT F8. Today `process.env` is read directly in 8 files, so a missing key
// fails on first request instead of at boot.
//
// To close F8:
//   1. Call `loadEnv()` once from instrumentation.ts (or the server entrypoint).
//   2. Replace each direct `process.env.X` read with `env.X`.
//   3. Add a lint rule forbidding `process.env` outside this file.
//
// The schema below documents the keys the app actually reads today, verified by
// grepping `process.env` across app/, lib/ and scripts/.

import { z } from 'zod';

const EnvSchema = z.object({
  // Supabase — client-visible pair, read in the browser as well as on the server
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),

  // Supabase — server only. Bypasses RLS; must never reach the client bundle.
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),

  // Model providers
  GROQ_API_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),

  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * Parses and validates process.env, throwing on the first missing or malformed key.
 * Call once at boot so configuration problems surface immediately (§5.4: fail fast,
 * not on first request).
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(source);

  if (!result.success) {
    const missing = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${missing}`);
  }

  return result.data;
}
