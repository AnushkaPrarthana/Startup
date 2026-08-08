// server/validators/parseRequest.ts
//
// Validate at the edge, once (Guidelines §5.2, rule 17). Everything downstream
// receives a parsed, typed value and trusts it — no service re-checks the same input.
//
// These helpers throw ValidationError; the route's single catch hands it to
// toErrorResponse(), so no call site picks a status code.
//
// Wire-contract note: the client-visible message defaults to each route's original
// wording (passed via `message`) so adding real validation changes no response text.
// Zod's per-field detail goes to `context`, which is logged but never serialized.

import type { z } from 'zod';
import { ValidationError } from '@/server/errors';

/** Renders zod issues as "field: reason; field2: reason" for logs. */
function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('; ');
}

/**
 * Reads and validates a JSON request body.
 *
 * @param message client-facing text when validation fails. Pass the route's existing
 *                wording to keep the response contract unchanged; omit for zod's detail.
 */
export async function parseJsonBody<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
  message?: string
): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError('Invalid JSON request body');
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = formatIssues(result.error);
    throw new ValidationError(message ?? detail, { context: detail });
  }

  return result.data;
}

/**
 * Validates query-string parameters. Repeated keys collapse to the last value,
 * matching `searchParams.get()` semantics that callers already rely on.
 */
export function parseQuery<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
  message?: string
): z.infer<S> {
  const { searchParams } = new URL(request.url);
  const raw = Object.fromEntries(searchParams.entries());

  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = formatIssues(result.error);
    throw new ValidationError(message ?? detail, { context: detail });
  }

  return result.data;
}

/**
 * Validates an already-parsed value (multipart forms, pre-read bodies).
 */
export function parseValue<S extends z.ZodTypeAny>(
  value: unknown,
  schema: S,
  message?: string
): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const detail = formatIssues(result.error);
    throw new ValidationError(message ?? detail, { context: detail });
  }

  return result.data;
}
