import { describe, expect, it } from "vitest";
import { normalizeSupportEmail } from "../app/lib/support";

describe("normalizeSupportEmail", () => {
  it("hides the support link when the env var is unset or blank", () => {
    expect(normalizeSupportEmail(undefined)).toBeNull();
    expect(normalizeSupportEmail("")).toBeNull();
    expect(normalizeSupportEmail("   ")).toBeNull();
  });

  it("hides the support link for values that are not email addresses", () => {
    expect(normalizeSupportEmail("support")).toBeNull();
    expect(normalizeSupportEmail("support@example")).toBeNull();
    expect(normalizeSupportEmail("two words@example.com")).toBeNull();
  });

  it("returns a trimmed email address when configured", () => {
    expect(normalizeSupportEmail("support@example.com")).toBe(
      "support@example.com",
    );
    expect(normalizeSupportEmail("  support@example.com  ")).toBe(
      "support@example.com",
    );
  });
});
