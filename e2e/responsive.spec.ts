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
  "/en/onboarding",
  "/en/admin",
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

test("branding API and manual payment center render cleanly without credentials", async ({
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
  expect(brandJson.data.branding.instituteName).toBe("CoachHub");

  const healthRes = await request.get("/api/v1/health");
  expect(healthRes.status()).toBe(200);
  const healthJson = (await healthRes.json()) as {
    data: { paymentProvider: string };
  };
  expect(healthJson.data.paymentProvider).toBe("manual");

  await page.goto("/en/student");
  await expect(
    page.getByText("Institute Payment Details (Manual / UPI / Bank)"),
  ).toBeVisible();
  await expect(page.getByText("Submit Payment Reference")).toBeVisible();
});
