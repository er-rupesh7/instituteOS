import { notFound } from "next/navigation";
import { loadPublicInstitutePayload } from "@/lib/website/loader";
import { InstitutePublicSite } from "@/components/public/InstitutePublicSite";

export const dynamic = "force-dynamic";

export default async function InstituteMicrositePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const payload = await loadPublicInstitutePayload(orgSlug);

  if (!payload) {
    notFound();
  }

  return <InstitutePublicSite payload={payload} />;
}
