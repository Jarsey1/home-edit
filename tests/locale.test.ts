import { describe, expect, it } from "vitest";
import { localeFromAcceptLanguage } from "../app/lib/locale";

describe("localeFromAcceptLanguage", () => {
  it("detects Spanish device languages", () => {
    expect(localeFromAcceptLanguage("es")).toBe("es");
    expect(localeFromAcceptLanguage("es-US")).toBe("es");
    expect(localeFromAcceptLanguage("es-419,es;q=0.9,en;q=0.8")).toBe("es");
    expect(localeFromAcceptLanguage("ES-mx")).toBe("es");
  });

  it("detects English device languages", () => {
    expect(localeFromAcceptLanguage("en")).toBe("en");
    expect(localeFromAcceptLanguage("en-US,en;q=0.9")).toBe("en");
  });

  it("respects q-values over header order", () => {
    expect(localeFromAcceptLanguage("en-US,es;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("es;q=0.8,en;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("en;q=0.8,es;q=0.9")).toBe("es");
  });

  it("uses header order to break q-value ties", () => {
    expect(localeFromAcceptLanguage("es,en")).toBe("es");
    expect(localeFromAcceptLanguage("en,es")).toBe("en");
  });

  it("treats q=0 as not acceptable", () => {
    expect(localeFromAcceptLanguage("es;q=0,en;q=0.5")).toBe("en");
    expect(localeFromAcceptLanguage("en;q=0,es;q=0.5")).toBe("es");
  });

  it("falls back to English for unsupported or missing headers", () => {
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("*")).toBe("en");
    expect(localeFromAcceptLanguage("")).toBe("en");
    expect(localeFromAcceptLanguage(null)).toBe("en");
    expect(localeFromAcceptLanguage(undefined)).toBe("en");
  });

  it("skips unsupported languages to find a supported one", () => {
    expect(localeFromAcceptLanguage("fr-CA,es-MX;q=0.8,en;q=0.7")).toBe("es");
  });
});
