import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { loadPublicInstitutePayload } from "@/lib/website/loader";

export async function GET(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get("orgSlug") ?? undefined;
  const payload = await loadPublicInstitutePayload(orgSlug);

  if (!payload) {
    return apiError("ORG_NOT_FOUND", "Coaching institute not found", 404);
  }

  return apiSuccess(payload);
}
