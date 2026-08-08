// server/errors/AppError.ts
//
// Typed application errors (Guidelines §5.3, rule 18).
//
// Services and controllers THROW these; the HTTP layer never chooses a status code
// by hand. `toErrorResponse()` is the single place that translates a thrown error
// into a Response — the App Router equivalent of Express's error-handling middleware.
//
// Wire contract: the response body stays `{ error: <string>, ...details }`, which is
// what every existing client reads (`data.error`). `details` exists so a route can
// attach extra fields — e.g. `viva/start` returns `vivaLocked: true` alongside its 403.

export type AppErrorCode =
  | 'VALIDATION'
  | 'AUTH'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNPROCESSABLE'
  | 'UPSTREAM'
  | 'INTERNAL';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  /** Extra fields merged into the JSON response body alongside `error`. */
  readonly details?: Record<string, unknown>;
  /** Non-public diagnostic context — logged, never serialized to the client. */
  readonly context?: unknown;

  constructor(
    code: AppErrorCode,
    status: number,
    message: string,
    options?: { details?: Record<string, unknown>; context?: unknown }
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.details = options?.details;
    this.context = options?.context;
    Error.captureStackTrace?.(this, new.target);
  }
}

/** 400 — malformed or schema-invalid request body/params. */
export class ValidationError extends AppError {
  constructor(message = 'Invalid request', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('VALIDATION', 400, message, options);
  }
}

/** 401 — missing or invalid session. */
export class AuthError extends AppError {
  constructor(message = 'Unauthorized', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('AUTH', 401, message, options);
  }
}

/** 403 — authenticated but not permitted (plan limit, gate not met, not the owner). */
export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('FORBIDDEN', 403, message, options);
  }
}

/** 404 — the addressed resource does not exist (or is not visible to this caller). */
export class NotFoundError extends AppError {
  constructor(message = 'Not found', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('NOT_FOUND', 404, message, options);
  }
}

/** 409 — concurrent modification; the optimistic-lock version moved under us. */
export class ConflictError extends AppError {
  constructor(message = 'Conflict', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('CONFLICT', 409, message, options);
  }
}

/** 422 — well-formed request the system understood but could not act on. */
export class UnprocessableError extends AppError {
  constructor(message = 'Unprocessable request', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('UNPROCESSABLE', 422, message, options);
  }
}

/** 502 — an upstream dependency (Groq, OpenAI, Bunny, Supabase) failed after retries. */
export class UpstreamError extends AppError {
  constructor(message = 'Upstream service unavailable', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('UPSTREAM', 502, message, options);
  }
}

/** 500 — unexpected. Always logged with a stack trace. */
export class InternalError extends AppError {
  constructor(message = 'Internal server error', options?: { details?: Record<string, unknown>; context?: unknown }) {
    super('INTERNAL', 500, message, options);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
