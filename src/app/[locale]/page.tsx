import { loadPublicInstitutePayload } from "@/lib/website/loader";
import { InstitutePublicSite } from "@/components/public/InstitutePublicSite";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const payload = await loadPublicInstitutePayload();
  if (!payload) {
    return null;
  }
  return <InstitutePublicSite payload={payload} />;
}
