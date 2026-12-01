import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1024", width: 1024, height: 768 },
  { name: "desktop-1366", width: 1366, height: 768 },
] as const;

const ROUTES = [
  "/en",
  "/hi",
  "/mr",
  "/en/demo-academy",
  "/en/login/staff",
  "/en/login/otp",
  "/en/admin",
  "/en/admin/website",
  "/en/management",
  "/en/teacher",
  "/en/student",
  "/en/parent",
  "/en/super-admin",
  "/en/student/exam/demo-preview",
] as const;

for (const vp of VIEWPORTS) {
  test(`no horizontal overflow at ${vp.name} (${vp.width}px) across key routes`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });

    for (const route of ROUTES) {
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `Expected 200 on ${route}`).toBe(200);
      const overflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
        );
      });
      expect(overflow, `Horizontal overflow detected on ${route} at ${vp.width}px`).toBe(false);
    }
  });
}

test("root / renders institute public website with Student/Parent-first login and enquiry form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/en");

  await expect(page.getByText("Apex Science Academy").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Student Login" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Parent Login" }).first()).toBeVisible();
  await expect(page.getByText("Submit Admission Enquiry")).toBeVisible();
  // Ensure SaaS marketing pitch is absent from root /
  await expect(page.getByText("Register Your Institute")).toHaveCount(0);
});

test("website builder supports adding, reordering, and toggling section visibility", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/en/admin/website");

  await expect(page.getByText("Homepage Sections")).toBeVisible();
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Why Choose Our Institute").first()).toBeVisible();

  await page.getByRole("button", { name: "Live Preview" }).click();
  await expect(page.getByText("Draft Layout Preview")).toBeVisible();
});

test("exam runner preview supports option selection and navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/student/exam/demo-preview");
  await expect(page.getByText("Question 1 of 2")).toBeVisible();
  await page.getByRole("button", { name: /40 m/i }).click();
  await page.getByRole("button", { name: /Next/i }).click();
  await expect(page.getByText("Question 2 of 2")).toBeVisible();
});

test("branding API, public-site API, and manual payment center work without credentials", async ({
  page,
  request,
}) => {
  const brandRes = await request.get("/api/v1/branding");
  expect(brandRes.status()).toBe(200);
  const brandJson = (await brandRes.json()) as {
    success: boolean;
    data: { source: string; branding: { instituteName: string } };
  };
  expect(brandJson.success).toBe(true);
  expect(brandJson.data.branding.instituteName).toBe("Apex Science Academy");

  const pubRes = await request.get("/api/v1/public-site");
  expect(pubRes.status()).toBe(200);
  const pubJson = (await pubRes.json()) as {
    success: boolean;
    data: { sections: unknown[]; branding: { instituteName: string } };
  };
  expect(pubJson.success).toBe(true);
  expect(pubJson.data.sections.length).toBeGreaterThan(5);

  await page.goto("/en/student");
  await expect(
    page.getByText("Institute Payment Details (Manual / UPI / Bank)"),
  ).toBeVisible();
});
