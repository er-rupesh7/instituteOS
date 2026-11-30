import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/v1/health", () => {
  it("returns standard API envelope with supported locales", async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const json = (await response.json()) as {
      success: boolean;
      data: { service: string; locales: string[] };
      error: unknown;
      meta: { requestId: string; timestamp: string };
    };

    expect(json.success).toBe(true);
    expect(json.error).toBeNull();
    expect(json.data.service).toBe("coachhub-api");
    expect(json.data.locales).toEqual(["en", "hi", "mr"]);
    expect(json.meta.requestId).toBeTruthy();
  });
});
