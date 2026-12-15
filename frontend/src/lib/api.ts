export const API_URL = (
  import.meta.env.VITE_API_URL ?? "http://localhost:5000"
).replace(/\/$/, "");

const TOKEN_KEY = "ledgerguard.token";

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage unavailable: session lasts until reload */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

/** Error carrying everything the backend tells us about a failed call. */
export class ApiError extends Error {
  status: number;
  traceId?: string;

  constructor(message: string, status: number, traceId?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.traceId = traceId;
  }
}

interface Envelope<T> {
  success: boolean;
  message?: string;
  data?: T;
  traceId?: string;
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

/** AuthProvider registers this so an expired token signs the user out. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler;
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** Login/register return 401/409 for bad input, which is not a session expiry. */
  public?: boolean;
}

export async function request<T>(
  path: string,
  { method = "GET", body, query, public: isPublic }: RequestOptions = {}
): Promise<T & { _meta: { message?: string; status: number } }> {
  const url = new URL(`${API_URL}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = tokenStore.get();
  if (token && !isPublic) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "Can't reach the server. Check your connection and that the backend is running.",
      0
    );
  }

  let payload: Envelope<T> | null = null;
  try {
    payload = (await res.json()) as Envelope<T>;
  } catch {
    /* non-JSON body */
  }

  const traceId = payload?.traceId ?? res.headers.get("X-Trace-Id") ?? undefined;

  if (!res.ok || !payload?.success) {
    if (res.status === 401 && !isPublic) onUnauthorized?.();
    throw new ApiError(
      payload?.message ?? `Request failed (${res.status})`,
      res.status,
      traceId
    );
  }

  // Attach the response status/message so callers can tell 200 from 201, etc.
  return Object.assign({}, payload.data as T, {
    _meta: { message: payload.message, status: res.status },
  });
}
