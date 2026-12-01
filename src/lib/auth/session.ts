import type { NextRequest } from "next/server";
import { createClient, type User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export function extractBearerToken(
  request?: Pick<NextRequest, "headers"> | Request,
): string | null {
  const raw = request?.headers.get("authorization");
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

/**
 * Resolves the authenticated Supabase user from either:
 * 1. `Authorization: Bearer <supabase_jwt>` (Capacitor / mobile / API clients)
 * 2. Next.js SSR cookie session (`createSupabaseServerClient()`)
 *
 * Always validates tokens against Supabase Auth (never trusts unverified JWT payloads).
 */
export async function resolveAuthenticatedUser(
  request?: Pick<NextRequest, "headers"> | Request,
): Promise<{ user: User | null; error: Error | null; authScheme: "bearer" | "cookie" }> {
  const bearerToken = extractBearerToken(request);

  if (bearerToken) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(bearerToken);
      return { user, error, authScheme: "bearer" };
    } catch {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anonKey) {
        return {
          user: null,
          error: new Error("Supabase public configuration missing"),
          authScheme: "bearer",
        };
      }
      const stateless = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const {
        data: { user },
        error,
      } = await stateless.auth.getUser(bearerToken);
      return { user, error, authScheme: "bearer" };
    }
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  return { user, error, authScheme: "cookie" };
}
