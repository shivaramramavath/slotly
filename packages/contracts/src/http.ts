import { z } from 'zod';

export const ErrorCodeSchema = z.enum([
  'TENANT_FORBIDDEN',
  'STALE_REV',
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
  'INVALID_CREDENTIALS',
  'TOTP_REQUIRED',
  'EMAIL_NOT_VERIFIED',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_DEACTIVATED',
  'INSTITUTION_SUSPENDED',
  'CSRF_INVALID',
  'LAST_DESIGNER_FORBIDDEN',
  'STRUCTURE_NODE_IN_USE',
  'FACULTY_ROOM_TEACHING_FORBIDDEN',
  'RESOURCE_IN_USE',
  'DUPLICATE_RESOURCE',
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ErrorResponseSchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
  details: z.unknown().optional(),
  requestId: z.string(),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export function createPaginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    nextCursor: z.string().nullable().optional(),
  });
}

export const IdempotencyHeaderSchema = z.object({
  'idempotency-key': z.string().min(8).max(128),
});
export type IdempotencyHeader = z.infer<typeof IdempotencyHeaderSchema>;

/**
 * Neutralizes CSV formula injection (=, +, -, @, tab, CR) and quotes safely.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
