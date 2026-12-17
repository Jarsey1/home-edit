import { describe, expect, it } from "vitest";
import {
  formatMoneyInput,
  formatMoneyInputText,
  isMoneyFeatureKey,
  parseMoneyInput,
} from "../app/lib/money-input";

describe("parseMoneyInput", () => {
  it("parses grouped and plain amounts", () => {
    expect(parseMoneyInput("850,000")).toEqual({
      value: 850000,
      empty: false,
      error: null,
    });
    expect(parseMoneyInput("850000").value).toBe(850000);
    expect(parseMoneyInput("1,250,000").value).toBe(1250000);
    expect(parseMoneyInput("850 000").value).toBe(850000);
    expect(parseMoneyInput("350").value).toBe(350);
  });

  it("accepts a dollar sign", () => {
    expect(parseMoneyInput("$850,000").value).toBe(850000);
    expect(parseMoneyInput("$ 850,000").value).toBe(850000);
    expect(parseMoneyInput("  $1,250,000.50 ").value).toBe(1250000.5);
  });

  it("keeps blank unknown instead of zero", () => {
    for (const raw of ["", "   ", null, undefined]) {
      expect(parseMoneyInput(raw)).toEqual({
        value: null,
        empty: true,
        error: null,
      });
    }
    expect(parseMoneyInput("0")).toEqual({
      value: 0,
      empty: false,
      error: null,
    });
  });

  it("reports invalid amounts instead of discarding them", () => {
    for (const raw of ["abc", "850k", "$", "12,34,56", "1.2.3", "--5", "85a0"]) {
      const result = parseMoneyInput(raw);
      expect(result.value, raw).toBeNull();
      expect(result.empty, raw).toBe(false);
      expect(result.error, raw).toBe("invalid");
    }
  });

  it("reports negative amounts separately", () => {
    expect(parseMoneyInput("-5").error).toBe("negative");
    expect(parseMoneyInput("-$5").error).toBe("negative");
    expect(parseMoneyInput("$-5").error).toBe("negative");
  });

  it("accepts decimal amounts, including a decimal comma", () => {
    expect(parseMoneyInput("350.50").value).toBe(350.5);
    expect(parseMoneyInput("350,50").value).toBe(350.5);
    expect(parseMoneyInput("850,000.50").value).toBe(850000.5);
    expect(parseMoneyInput("1.250.000,50").value).toBe(1250000.5);
    // A single dot is a decimal point, as before: not European grouping.
    expect(parseMoneyInput("850.000").value).toBe(850);
  });

  it("enforces min/max when given", () => {
    expect(parseMoneyInput("5", { min: 10 }).error).toBe("invalid");
    expect(parseMoneyInput("500", { max: 100 }).error).toBe("invalid");
    expect(parseMoneyInput("50", { min: 10, max: 100 }).value).toBe(50);
  });

  it("passes numbers through with the same rules", () => {
    expect(parseMoneyInput(850000).value).toBe(850000);
    expect(parseMoneyInput(Number.NaN).error).toBe("invalid");
    expect(parseMoneyInput(-1).error).toBe("negative");
  });
});

describe("formatMoneyInput", () => {
  it("groups thousands and keeps cents", () => {
    expect(formatMoneyInput(850000)).toBe("850,000");
    expect(formatMoneyInput(1250000.5)).toBe("1,250,000.5");
    expect(formatMoneyInput(350)).toBe("350");
    expect(formatMoneyInput(0)).toBe("0");
  });

  it("renders unknown as blank, not zero", () => {
    expect(formatMoneyInput(null)).toBe("");
    expect(formatMoneyInput(undefined)).toBe("");
  });
});

describe("formatMoneyInputText (live typing)", () => {
  it("groups digits as they are typed", () => {
    expect(formatMoneyInputText("8")).toBe("8");
    expect(formatMoneyInputText("850")).toBe("850");
    expect(formatMoneyInputText("8500")).toBe("8,500");
    expect(formatMoneyInputText("850000")).toBe("850,000");
    expect(formatMoneyInputText("1250000")).toBe("1,250,000");
    expect(formatMoneyInputText("$850000")).toBe("$850,000");
  });

  it("preserves decimals and a trailing decimal point", () => {
    expect(formatMoneyInputText("850000.")).toBe("850,000.");
    expect(formatMoneyInputText("850000.50")).toBe("850,000.50");
    expect(formatMoneyInputText("350.5")).toBe("350.5");
  });

  it("does not regroup a decimal comma or in-progress grouping", () => {
    expect(formatMoneyInputText("350,50")).toBe("350,50");
    expect(formatMoneyInputText("850,")).toBe("850,");
    expect(formatMoneyInputText("850,00")).toBe("850,00");
    expect(formatMoneyInputText("850,000")).toBe("850,000");
  });

  it("leaves invalid text in place for the error message", () => {
    expect(formatMoneyInputText("abc")).toBe("abc");
    expect(formatMoneyInputText("850k")).toBe("850k");
    expect(formatMoneyInputText("-5")).toBe("-5");
    expect(formatMoneyInputText("")).toBe("");
  });

  it("round-trips through the parser", () => {
    for (const raw of ["850000", "$850,000", "350,50", "1250000.50"]) {
      expect(parseMoneyInput(formatMoneyInputText(raw)).error).toBeNull();
    }
    expect(parseMoneyInput(formatMoneyInputText("850000")).value).toBe(850000);
  });
});

describe("isMoneyFeatureKey", () => {
  it("knows the financial requirement keys", () => {
    expect(isMoneyFeatureKey("price")).toBe(true);
    expect(isMoneyFeatureKey("hoa")).toBe(true);
    expect(isMoneyFeatureKey("monthlyOwnershipCost")).toBe(true);
    expect(isMoneyFeatureKey("beds")).toBe(false);
    expect(isMoneyFeatureKey("sqft")).toBe(false);
  });
});
