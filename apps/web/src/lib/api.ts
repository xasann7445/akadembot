import { authHeaders } from "./telegram";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown; form?: FormData }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? "GET",
    headers: { ...authHeaders(), ...(init?.body ? { "content-type": "application/json" } : {}) },
    body: init?.form ?? (init?.body ? JSON.stringify(init.body) : undefined),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "server_error");
  return data as T;
}

export const errorCode = (error: unknown) => (error instanceof ApiError ? error.code : "server_error");

/** crypto.randomUUID faqat xavfsiz kontekstda bor (http:// LAN manzilida yoʻq). */
export const requestKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
