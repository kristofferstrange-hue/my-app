import type { ZodType } from './zod';

/**
 * Shared helper for request-body validators built on Zod (ADR-0001 Amendment 1, TASK-0007).
 * Every validator answers the same way: `{ ok: true, value }` or `{ ok: false, fields }`, where
 * `fields` lists every invalid top-level field in a fixed order. The API sends `fields` as
 * `400 VALIDATION {details: {fields}}`; the pages use it to mark inputs.
 *
 * A body that is not a plain object is checked as `{}`, so every required field is listed.
 */
export type Validation<Value, Field extends string> =
  { ok: true; value: Value } | { ok: false; fields: Field[] };

export function validateBody<Value, Field extends string>(
  schema: ZodType<Value>,
  fieldOrder: readonly Field[],
  body: unknown,
): Validation<Value, Field> {
  const record = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const parsed = schema.safeParse(record);
  if (parsed.success) return { ok: true, value: parsed.data };
  const bad = new Set(parsed.error.issues.map((issue) => issue.path[0]));
  return { ok: false, fields: fieldOrder.filter((field) => bad.has(field)) };
}
