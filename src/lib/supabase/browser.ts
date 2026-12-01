import { createBrowserClient } from "@supabase/ssr";
import { validateEnvironment } from "@/lib/env";

export function isSupabaseConfigured(): boolean {
  return validateEnvironment({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }).supabasePublicReady;
}

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!isSupabaseConfigured() || !url || !anonKey) {
    throw new Error(
      "Supabase public environment variables are not configured.",
    );
  }

  return createBrowserClient(url, anonKey);
}
