const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) {
    super(message);
  }
}

interface RequestOpts {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

export async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: opts.method ?? "GET",
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: "include",
    signal: opts.signal,
  });
  if (!res.ok) {
    let msg = res.statusText;
    let detail: unknown;
    try {
      const data = await res.json();
      msg = data.error ?? msg;
      detail = data;
    } catch {
      /* non-json error */
    }
    throw new ApiError(res.status, msg, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ id: string; email: string; displayName: string }>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    }),
  logout: () => request<{ ok: true }>("/api/auth/logout", { method: "POST" }),
  me: () => request<{ id: string; email: string; displayName: string }>("/api/auth/me"),

  startSync: (username: string) =>
    request<{ jobId: string }>("/api/sync/start", { method: "POST", body: { username } }),
  syncJob: (id: string) => request<any>(`/api/sync/jobs/${id}`),

  dashboard: (username: string) => request<any>(`/api/dashboard/${username}`),
  games: (username: string, params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
    return request<any>(`/api/games/${username}?${sp.toString()}`);
  },
  gameDetail: (id: string) => request<any>(`/api/games/detail/${id}`),

  saveReview: (body: unknown) => request<{ id: string }>("/api/review/save", { method: "POST", body }),
  getReview: (gameId: string, depth: number) => request<any>(`/api/review/${gameId}/${depth}`),

  explain: (body: unknown) => request<any>("/api/explain", { method: "POST", body }),
  quota: () => request<{ cap: number; used: number; remaining: number }>("/api/explain/quota"),
  tablebase: (fen: string) => request<{ tablebase: any }>(`/api/tablebase?fen=${encodeURIComponent(fen)}`),
};
