
// Always use the same-origin "/api" proxy in production builds so a leftover
// cross-origin NEXT_PUBLIC_API_URL cannot bypass the Next.js rewrite and break
// first-party SameSite=Lax cookies.
const API_URL =
  process.env.NODE_ENV === "production"
    ? "/api"
    : (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/+$/, "");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface ApiOptions extends RequestInit {
  token?: string;
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<T> {
  const { token, headers, ...requestOptions } = options;
  const method = (requestOptions.method || "GET").toUpperCase();
  const isStateChanging = !SAFE_METHODS.has(method);

  const response = await fetch(`${API_URL}${endpoint}`, {
    cache: "no-store",
    ...requestOptions,
    credentials: "include",
    headers: {
      ...(requestOptions.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(isStateChanging ? { "X-Requested-With": "TalkPDF" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const text = await response.text();
  let result: { message?: string } | null = null;

  if (text) {
    try {
      result = JSON.parse(text) as { message?: string };
    } catch {
      result = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      result?.message || "Something went wrong.",
      response.status
    );
  }

  return (result ?? {}) as T;
}
