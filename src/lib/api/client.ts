import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/browser";
import type { ApiResponse } from "@/types/domain";

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  organizationId?: string | null;
  includeBearerToken?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface ApiClientResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: {
    code: string;
    message: string;
    details?: unknown;
  } | null;
}

/**
 * Resolves relative `/api/...` paths cleanly across:
 * - Web & Hosted Capacitor WebView (relative same-origin URL when NEXT_PUBLIC_API_BASE_URL is unset)
 * - Future packaged mobile builds pointing to a hosted HTTPS API origin (`NEXT_PUBLIC_API_BASE_URL`)
 */
export function resolveApiUrl(
  path: string,
  configuredBaseUrl: string | undefined = process.env.NEXT_PUBLIC_API_BASE_URL,
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const trimmedBase = configuredBaseUrl?.trim().replace(/\/+$/, "");
  if (!trimmedBase) {
    return normalizedPath;
  }
  return `${trimmedBase}${normalizedPath}`;
}

async function resolveOptionalAccessToken(): Promise<string | null> {
  if (typeof window === "undefined" || !isSupabaseConfigured()) {
    return null;
  }
  try {
    const supabase = createSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Shared API client returning standardized `{ ok, status, data, error }` results.
 * Automatically propagates `x-organization-id` and attaches Bearer tokens when
 * calling a separate hosted API base URL (e.g. from Capacitor WebView) or when opted in.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiClientResult<T>> {
  const url = resolveApiUrl(path);
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.organizationId
      ? { "x-organization-id": options.organizationId }
      : {}),
    ...options.headers,
  };

  const isCrossOrigin = /^https?:\/\//i.test(url);
  if ((isCrossOrigin || options.includeBearerToken) && !headers.Authorization) {
    const token = await resolveOptionalAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    const json = (await response.json().catch(() => null)) as
      | ApiResponse<T>
      | null;

    if (!response.ok || !json?.success) {
      return {
        ok: false,
        status: response.status,
        data: null,
        error: json?.error ?? {
          code: response.status === 401 ? "UNAUTHORIZED" : "REQUEST_FAILED",
          message:
            response.status === 401
              ? "Your session has expired. Please sign in again."
              : `Request failed (HTTP ${response.status})`,
        },
      };
    }

    return {
      ok: true,
      status: response.status,
      data: json.data,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: {
        code: "NETWORK_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Network request failed. Check your connection.",
      },
    };
  }
}
