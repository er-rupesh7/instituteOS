import { apiSuccess } from "@/lib/utils/api";
import { validateEnvironment } from "@/lib/env";

export async function GET() {
  const env = validateEnvironment();
  return apiSuccess({
    service: "coachhub-api",
    version: "1.1.0",
    supabaseConfigured: env.supabaseServerReady,
    paymentProvider: env.paymentProvider,
    locales: ["en", "hi", "mr"],
  });
}
