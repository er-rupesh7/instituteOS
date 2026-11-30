import { apiSuccess } from "@/lib/utils/api";
import { isSupabaseConfigured } from "@/lib/supabase/browser";

export async function GET() {
  return apiSuccess({
    service: "coachhub-api",
    version: "1.0.0",
    supabaseConfigured: isSupabaseConfigured(),
    locales: ["en", "hi", "mr"],
  });
}
