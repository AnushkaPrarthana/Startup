// server/errors/toErrorResponse.ts
//
// The single translator from thrown error → HTTP Response (Guidelines §5.3).
// Route handlers have exactly one `catch`, and it delegates here. No route
// picks a status code by hand.

import { AppError, isAppError } from './AppError';

/**
 * Translates any thrown value into the JSON error response shape every client
 * already expects: `{ error: <string> }`, plus any `details` the error carried.
 *
 * Unknown (non-AppError) throws are treated as bugs: logged with their stack and
 * reported as a generic 500, so internal messages never leak to the client.
 *
 * @param err   the caught value
 * @param route identifier used in the log line, e.g. 'POST /api/viva/respond'
 */
export function toErrorResponse(err: unknown, route: string): Response {
  if (isAppError(err)) {
    logAppError(err, route);
    return Response.json(
      { error: err.message, ...(err.details ?? {}) },
      { status: err.status }
    );
  }

  // Unexpected — this is a bug, not a handled condition. Log everything.
  console.error(`[${route}] Unhandled error:`, err);
  return Response.json({ error: 'Internal server error' }, { status: 500 });
}

/**
 * Expected errors (400/401/403/404/409/422) are normal traffic and log at warn.
 * Server-side faults (5xx) log at error with full context.
 *
 * NOTE: uses console until structured logging lands — see TECH_DEBT "Minor / logged"
 * (§5.7 requires JSON logs with requestId/userId).
 */
function logAppError(err: AppError, route: string): void {
  if (err.status >= 500) {
    console.error(`[${route}] ${err.code}: ${err.message}`, err.context ?? '', err.stack);
    return;
  }
  console.warn(`[${route}] ${err.code}: ${err.message}`, err.context ?? '');
}
