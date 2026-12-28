"use client";

// Minimal typed fetch helper for the CARDINAL API (same-origin).
// All routes return either the unwrapped JSON payload or { error, code }.

export class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const msg =
      body && typeof body === "object" && "error" in (body as Record<string, unknown>)
        ? String((body as { error: unknown }).error)
        : `Request failed (${res.status})`;
    const code =
      body && typeof body === "object" && "code" in (body as Record<string, unknown>)
        ? String((body as { code: unknown }).code)
        : "HTTP_ERROR";
    throw new ApiClientError(code, msg, res.status);
  }
  return (body ?? {}) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "POST", body: data === undefined ? undefined : JSON.stringify(data) }),
  patch: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(data ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/**
 * Build a same-origin URL for one-click downloads (GET routes with
 * Content-Disposition).
 */
export function downloadUrl(path: string): string {
  return path;
}
