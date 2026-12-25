import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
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

export interface ApiFetchOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string> | Headers;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retried401?: boolean;
  _retryCount?: number;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

let fallbackSeq = 0;

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackSeq += 1;
  return `req_${Date.now()}_${fallbackSeq}`;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)slotly_csrf=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function mapAxiosError(err: AxiosError): ApiClientError {
  const status = err.response?.status ?? 0;
  const raw = err.response?.data;
  const parsed = ErrorResponseSchema.safeParse(raw);
  if (parsed.success) {
    return new ApiClientError(status, parsed.data);
  }
  const headerReqId = err.response?.headers?.['x-request-id'];
  return new ApiClientError(status, {
    code: status === 0 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR',
    message: err.message || 'Request failed',
    requestId: typeof headerReqId === 'string' ? headerReqId : 'unknown',
  });
}

const TERMINAL_SESSION_CODES = new Set([
  'SESSION_EXPIRED',
  'SESSION_REVOKED',
  'REFRESH_REUSE_DETECTED',
  'UNAUTHORIZED',
]);

function emitConnectionDegraded(degraded: boolean) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('slotly:connection-degraded', { detail: { degraded } }));
  }
}

function broadcastAuthEvent(type: 'REFRESH_DONE' | 'LOGOUT') {
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    const bc = new BroadcastChannel('slotly_auth');
    bc.postMessage({ type });
    bc.close();
  }
}

export function createHttpClient(baseURL: string = clientEnv.apiUrl): AxiosInstance {
  const instance = axios.create({
    baseURL,
    withCredentials: true,
    timeout: 15_000,
    headers: { 'Content-Type': 'application/json' },
  });

  let refreshPromise: Promise<void> | null = null;

  instance.interceptors.request.use((cfg) => {
    const method = (cfg.method ?? 'GET').toUpperCase();
    if (!cfg.headers['X-Request-Id']) {
      cfg.headers['X-Request-Id'] = generateId();
    }
    if (MUTATING_METHODS.has(method)) {
      if (!cfg.headers['Idempotency-Key']) {
        cfg.headers['Idempotency-Key'] = generateId();
      }
      const csrf = readCsrfCookie();
      if (csrf && !cfg.headers['X-CSRF-Token']) {
        cfg.headers['X-CSRF-Token'] = csrf;
      }
    }
    return cfg;
  });

  instance.interceptors.response.use(
    (res) => {
      emitConnectionDegraded(false);
      return res;
    },
    async (error: AxiosError) => {
      const cfg = error.config as RetryableConfig | undefined;
      if (!cfg || axios.isCancel(error)) {
        return Promise.reject(mapAxiosError(error));
      }

      const status = error.response?.status ?? 0;
      const method = (cfg.method ?? 'GET').toUpperCase();
      const url = cfg.url ?? '';

      if (status === 0 || status >= 502) {
        emitConnectionDegraded(true);
      }

      // 1. Safe GET retries on transient network / 502 / 503 / 504
      if (method === 'GET' && (status === 0 || RETRYABLE_STATUSES.has(status))) {
        const count = cfg._retryCount ?? 0;
        if (count < 2) {
          cfg._retryCount = count + 1;
          await new Promise((r) => setTimeout(r, 120 * cfg._retryCount!));
          return instance.request(cfg);
        }
      }

      // 2. Single-flight 401 silent refresh
      const isAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/refresh') ||
        url.includes('/auth/signup');
      if (status === 401 && !cfg._retried401 && !isAuthEndpoint) {
        cfg._retried401 = true;
        try {
          if (!refreshPromise) {
            refreshPromise = instance
              .post('/auth/refresh')
              .then(() => {
                broadcastAuthEvent('REFRESH_DONE');
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          await refreshPromise;
          return instance.request(cfg);
        } catch (refreshErr) {
          const mapped = axios.isAxiosError(refreshErr)
            ? mapAxiosError(refreshErr)
            : refreshErr instanceof ApiClientError
              ? refreshErr
              : null;

          const isTerminalSessionEnd =
            mapped !== null &&
            (mapped.status === 401 || TERMINAL_SESSION_CODES.has(mapped.code));

          if (isTerminalSessionEnd) {
            broadcastAuthEvent('LOGOUT');
            if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
              const next = `${window.location.pathname}${window.location.search}`;
              window.location.href = `/login?next=${encodeURIComponent(next)}&reason=session_expired`;
            }
          } else {
            // Network error / timeout / 5xx: keep the user signed in and surface degraded banner
            emitConnectionDegraded(true);
          }
        }
      }

      return Promise.reject(mapAxiosError(error));
    },
  );

  return instance;
}

export const httpClient = createHttpClient();

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
  baseUrl?: string,
): Promise<T> {
  const client = baseUrl && baseUrl !== clientEnv.apiUrl ? createHttpClient(baseUrl) : httpClient;
  const headers: Record<string, string> = {};
  if (options.headers instanceof Headers) {
    options.headers.forEach((v, k) => {
      headers[k] = v;
    });
  } else if (options.headers) {
    Object.assign(headers, options.headers);
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const res = await client.request<T>({
    url: path,
    method: options.method ?? 'GET',
    data: options.body,
    headers,
    signal: options.signal,
  });

  return res.data;
}
