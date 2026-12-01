import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  loadDeploymentBrandingConfig,
  mergeBrandingConfig,
  SYSTEM_DEFAULT_BRANDING,
} from "./resolver";
import { instituteBrandingSchema } from "./schema";

describe("White-Label Branding Configuration & Precedence", () => {
  it("loads and validates the repository config/institute.config.json file", () => {
    const cfg = loadDeploymentBrandingConfig("config/institute.config.json");
    expect(cfg.instituteName).toBe("Apex Science Academy");
    expect(cfg.availableLocales).toEqual(["en", "hi", "mr"]);
  });

  it("falls back safely to system defaults when config file is missing or invalid", () => {
    const missing = loadDeploymentBrandingConfig("/nonexistent/institute.config.json");
    expect(missing).toEqual(SYSTEM_DEFAULT_BRANDING);

    const tmpFile = path.join(os.tmpdir(), `bad-branding-${Date.now()}.json`);
    fs.writeFileSync(
      tmpFile,
      JSON.stringify({ primaryColor: "not-a-hex-color" }),
      "utf8",
    );
    try {
      const invalid = loadDeploymentBrandingConfig(tmpFile);
      expect(invalid).toEqual(SYSTEM_DEFAULT_BRANDING);
    } finally {
      fs.unlinkSync(tmpFile);
    }
  });

  it("applies organization DB overrides over deployment defaults without leaking across institutes", () => {
    const deployment = loadDeploymentBrandingConfig("config/institute.config.json");

    const orgA = mergeBrandingConfig(deployment, {
      instituteName: "Vidya Mandir Pune",
      shortName: "VMP",
      primaryColor: "#047857",
      login: { title: "Vidya Mandir Student Desk", subtitle: "OTP Login" },
    });

    const orgB = mergeBrandingConfig(deployment, {
      instituteName: "Sankalp NEET Kota",
      shortName: "SNK",
      primaryColor: "#7c3aed",
    });

    expect(orgA.instituteName).toBe("Vidya Mandir Pune");
    expect(orgA.primaryColor).toBe("#047857");
    expect(orgA.login.title).toBe("Vidya Mandir Student Desk");

    // Org B retains deployment defaults for login title and never inherits Org A's overrides
    expect(orgB.instituteName).toBe("Sankalp NEET Kota");
    expect(orgB.primaryColor).toBe("#7c3aed");
    expect(orgB.login.title).toBe(deployment.login.title);
  });

  it("rejects malformed hex colors in branding schema", () => {
    expect(
      instituteBrandingSchema.safeParse({
        instituteName: "Test Academy",
        shortName: "TA",
        primaryColor: "blue",
      }).success,
    ).toBe(false);
  });
});
