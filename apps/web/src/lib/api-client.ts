import { ErrorResponseSchema, type ErrorResponse } from '@slotly/contracts';
import { clientEnv } from '@/config/env';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly requestId: string;

  constructor(status: number, err: ErrorResponse) {
    super(err.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = err.code;
    this.details = err.details;
    this.requestId = err.requestId;
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  idempotencyKey?: string;
}

const DEFAULT_API_URL = clientEnv.apiUrl;

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
  baseUrl: string = DEFAULT_API_URL,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.idempotencyKey) {
    headers.set('Idempotency-Key', options.idempotencyKey);
  }
  const method = (options.method ?? 'GET').toUpperCase();
  if (typeof document !== 'undefined' && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const match = document.cookie.match(/(?:^|;\s*)slotly_csrf=([^;]+)/);
    if (match?.[1]) {
      headers.set('X-CSRF-Token', decodeURIComponent(match[1]));
    }
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    let raw: unknown = null;
    try {
      raw = await response.json();
    } catch {
      raw = null;
    }

    const parsed = ErrorResponseSchema.safeParse(raw);
    if (parsed.success) {
      throw new ApiClientError(response.status, parsed.data);
    }

    throw new ApiClientError(response.status, {
      code: 'INTERNAL_ERROR',
      message: response.statusText || 'Request failed',
      requestId: response.headers.get('x-request-id') ?? 'unknown',
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
