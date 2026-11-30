import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CoachHub — Coaching Institute Platform",
    short_name: "CoachHub",
    description:
      "Multi-tenant SaaS for coaching institutes: Admissions, Online Tests, Proctoring, Scholarships, Batches, DPPs & Parent Reports.",
    start_url: "/en",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#1d4ed8",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
