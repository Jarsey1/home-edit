import { describe, expect, it } from "vitest";
import { en, es } from "../app/lib/i18n";

describe("i18n dictionaries", () => {
  it("keeps EN and ES keys in parity", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it("has no empty translations", () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim(), `en ${key}`).not.toBe("");
    }
    for (const [key, value] of Object.entries(es)) {
      expect(value.trim(), `es ${key}`).not.toBe("");
    }
  });

  it("carries the welcome value prop and 3-step explainer in both locales", () => {
    expect(en["welcome.valueProp"]).toContain("No listings, no agents");
    expect(es["welcome.valueProp"]).toContain("Sin listados, sin agentes");
    for (const key of [
      "welcome.step1",
      "welcome.step2",
      "welcome.step3",
      "notFound.title",
      "errorPage.title",
      "errorPage.retry",
    ] as const) {
      expect(en[key]).toBeTruthy();
      expect(es[key]).toBeTruthy();
      expect(es[key]).not.toBe(en[key]);
    }
  });
});
