export interface HttpRequestOptions {
  params?: Record<string, unknown>;
  signal?: AbortSignal;
  silent?: boolean;
  headers?: Record<string, string>;
}

/**
 * HTTP error raised by `analyzerHttp` preserving status, payload, and optional backend metrics.
 */
export class AnalyzerHttpError extends Error {
  status: number;
  data: unknown;
  metrics?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    data?: unknown,
    metrics?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AnalyzerHttpError";
    this.status = status;
    this.data = data;
    if (metrics !== undefined) {
      this.metrics = metrics;
    }
  }
}

type UnauthorizedListener = () => void;
type HttpActivityListener = (activeCount: number) => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();
const activityListeners = new Set<HttpActivityListener>();
let httpActivityCount = 0;

function getBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
}

function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

/**
 * Build a URL query string omitting `undefined`, `null`, and empty string values.
 */
export function buildQuery(params?: Record<string, unknown>): string {
  if (!params) {
    return "";
  }
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Register a callback invoked when a non-`/auth/` request responds with HTTP 401.
 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

/**
 * Subscribe to changes in the count of active non-silent HTTP requests.
 */
export function subscribeHttpActivity(listener: HttpActivityListener): () => void {
  activityListeners.add(listener);
  return () => {
    activityListeners.delete(listener);
  };
}

/**
 * Return the current count of in-flight non-silent HTTP requests.
 */
export function getHttpActivityCount(): number {
  return httpActivityCount;
}

function notifyActivity(): void {
  for (const listener of activityListeners) {
    listener(httpActivityCount);
  }
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

function readAuthToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem("auth_token") : null;
  } catch {
    return null;
  }
}

function extractMetrics(data: unknown): Record<string, unknown> | undefined {
  if (typeof data !== "object" || data === null || !("metrics" in data)) {
    return undefined;
  }
  const raw = (data as Record<string, unknown>).metrics;
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return undefined;
}

function extractErrorMessage(data: unknown, rawText: string, status: number): string {
  if (typeof data === "object" && data !== null) {
    const record = data as Record<string, unknown>;
    const candidate = record.detail ?? record.message ?? record.error;
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate;
    }
    if (candidate !== undefined && candidate !== null) {
      return JSON.stringify(candidate);
    }
  }
  if (rawText.trim()) {
    return rawText;
  }
  return `HTTP ${status}`;
}

async function parseErrorResponse(
  res: Response,
  normalizedPath: string,
): Promise<never> {
  let rawText = "";
  let data: unknown = null;

  if (typeof res.text === "function") {
    rawText = await res.text().catch(() => "");
    if (rawText) {
      try {
        data = JSON.parse(rawText) as unknown;
      } catch {
        data = rawText;
      }
    }
  } else if (typeof res.json === "function") {
    data = await res.json().catch(() => null);
  }

  if (res.status === 401 && !normalizedPath.startsWith("/auth/")) {
    notifyUnauthorized();
  }

  const message = extractErrorMessage(data, rawText, res.status);
  const metrics = extractMetrics(data);
  throw new AnalyzerHttpError(message, res.status, data, metrics);
}

function extractFilename(contentDisposition: string | null): string | undefined {
  if (!contentDisposition) {
    return undefined;
  }
  const utf8Match = /filename\*\s*=\s*(?:utf-8'')?([^;\n]+)/i.exec(contentDisposition);
  if (utf8Match?.[1]) {
    const raw = utf8Match[1].trim().replace(/^["']|["']$/g, "");
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  const basicMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i.exec(
    contentDisposition,
  );
  const name = basicMatch?.[1] ?? basicMatch?.[2];
  return name ? name.trim() : undefined;
}

async function performFetch(
  method: string,
  path: string,
  body?: unknown,
  opts?: HttpRequestOptions,
): Promise<Response> {
  const normalizedPath = normalizePath(path);
  const qs = buildQuery(opts?.params);
  const querySuffix = qs
    ? `${normalizedPath.includes("?") ? "&" : "?"}${qs.slice(1)}`
    : "";
  const url = `${getBaseUrl()}${normalizedPath}${querySuffix}`;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const headers: Record<string, string> = {};
  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }
  const token = readAuthToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (opts?.headers) {
    Object.assign(headers, opts.headers);
  }

  const init: RequestInit = {
    method,
    headers,
    credentials: "include",
    signal: opts?.signal,
  };

  if (body !== undefined) {
    init.body = isFormData ? (body as FormData) : JSON.stringify(body);
  }

  const trackActivity = !opts?.silent;
  if (trackActivity) {
    httpActivityCount += 1;
    notifyActivity();
  }

  try {
    const res = await fetch(url, init);
    if (!res.ok) {
      await parseErrorResponse(res, normalizedPath);
    }
    return res;
  } finally {
    if (trackActivity) {
      httpActivityCount = Math.max(0, httpActivityCount - 1);
      notifyActivity();
    }
  }
}

async function requestJson<T>(
  method: string,
  path: string,
  body?: unknown,
  opts?: HttpRequestOptions,
): Promise<T> {
  const res = await performFetch(method, path, body, opts);
  if (res.status === 204) {
    return undefined as T;
  }
  if (typeof res.text === "function") {
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
  return (await res.json()) as T;
}

/**
 * Extract a human-readable error message from an unknown thrown value.
 */
export function getErrorMessage(
  error: unknown,
  fallback = "Error inesperado",
): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return fallback;
}

/**
 * HTTP client adapter for the analyzer FastAPI backend.
 */
export const analyzerHttp = {
  get<T>(path: string, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("GET", path, undefined, opts);
  },

  poll<T>(path: string, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("GET", path, undefined, {
      ...opts,
      silent: opts?.silent ?? true,
    });
  },

  post<T>(path: string, body?: unknown, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("POST", path, body, opts);
  },

  put<T>(path: string, body?: unknown, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("PUT", path, body, opts);
  },

  patch<T>(path: string, body?: unknown, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("PATCH", path, body, opts);
  },

  del<T>(path: string, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("DELETE", path, undefined, opts);
  },

  upload<T>(path: string, formData: FormData, opts?: HttpRequestOptions): Promise<T> {
    return requestJson<T>("POST", path, formData, opts);
  },

  async downloadBlob(
    path: string,
    opts?: HttpRequestOptions,
  ): Promise<{ blob: Blob; filename?: string }> {
    const res = await performFetch("GET", path, undefined, opts);
    const blob = await res.blob();
    const filename = extractFilename(res.headers.get("Content-Disposition"));
    return filename ? { blob, filename } : { blob };
  },

  async postBlob(
    path: string,
    body?: unknown,
    opts?: HttpRequestOptions,
  ): Promise<{ blob: Blob; filename?: string }> {
    const res = await performFetch("POST", path, body, opts);
    const blob = await res.blob();
    const filename = extractFilename(res.headers.get("Content-Disposition"));
    return filename ? { blob, filename } : { blob };
  },
};

/** Trigger a client-side file download from a fetched `Blob`. */
export function triggerBlobDownload(
  blob: Blob,
  fallbackFilename: string,
  headerFilename?: string,
): void {
  if (typeof window === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = headerFilename ?? fallbackFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
