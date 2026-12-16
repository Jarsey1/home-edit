import { describe, expect, it } from "vitest";
import {
  DailyCap,
  IpRateLimiter,
  isCompleteStreetAddress,
  streetViewPreviewSrc,
  normalizeAddress,
  parseDailyCap,
  photoSourceForMetadataStatus,
  streetViewEnabled,
  utcDayKey,
} from "../app/lib/street-view";

describe("streetViewEnabled", () => {
  it("defaults on, honors kill-switch values", () => {
    expect(streetViewEnabled(undefined)).toBe(true);
    expect(streetViewEnabled("true")).toBe(true);
    expect(streetViewEnabled("false")).toBe(false);
    expect(streetViewEnabled(" FALSE ")).toBe(false);
    expect(streetViewEnabled("0")).toBe(false);
    expect(streetViewEnabled("off")).toBe(false);
  });
});

describe("parseDailyCap", () => {
  it("defaults to 300 and parses valid values", () => {
    expect(parseDailyCap(undefined)).toBe(300);
    expect(parseDailyCap("100")).toBe(100);
    expect(parseDailyCap("0")).toBe(0);
    expect(parseDailyCap("abc")).toBe(300);
    expect(parseDailyCap("-5")).toBe(300);
  });
});

describe("normalizeAddress", () => {
  it("joins address and city into a stable cache key", () => {
    expect(normalizeAddress("3685  W 85th Path", "Hialeah, FL 33018")).toBe(
      "3685 w 85th path, hialeah, fl 33018",
    );
    expect(normalizeAddress("123 Test St")).toBe("123 test st");
    expect(normalizeAddress("123 Test St", "  ")).toBe("123 test st");
  });
});

describe("DailyCap", () => {
  it("consumes up to the cap and resets next UTC day", () => {
    const cap = new DailyCap(2);
    const day1 = new Date("2026-12-16T12:00:00Z");
    expect(cap.tryConsume(day1)).toBe(true);
    expect(cap.tryConsume(day1)).toBe(true);
    expect(cap.tryConsume(day1)).toBe(false);
    expect(cap.used).toBe(2);
    const day2 = new Date("2026-12-17T00:00:01Z");
    expect(cap.tryConsume(day2)).toBe(true);
    expect(cap.used).toBe(1);
  });

  it("cap of 0 blocks everything", () => {
    expect(new DailyCap(0).tryConsume(new Date())).toBe(false);
  });
});

describe("IpRateLimiter", () => {
  it("allows up to the limit per window per IP", () => {
    const limiter = new IpRateLimiter(2, 60_000);
    expect(limiter.allow("1.2.3.4", 0)).toBe(true);
    expect(limiter.allow("1.2.3.4", 1000)).toBe(true);
    expect(limiter.allow("1.2.3.4", 2000)).toBe(false);
    expect(limiter.allow("5.6.7.8", 2000)).toBe(true);
    expect(limiter.allow("1.2.3.4", 61_000)).toBe(true);
  });
});

describe("utcDayKey", () => {
  it("formats the UTC date", () => {
    expect(utcDayKey(new Date("2026-12-16T23:59:59Z"))).toBe("2026-12-16");
  });
});

describe("isCompleteStreetAddress", () => {
  it("accepts a street number plus street name", () => {
    expect(isCompleteStreetAddress("3685 W 85th Path")).toBe(true);
    expect(isCompleteStreetAddress("123 Test St")).toBe(true);
    expect(isCompleteStreetAddress("123A Main Street")).toBe(true);
  });

  it("rejects partial typing and non-addresses", () => {
    expect(isCompleteStreetAddress(undefined)).toBe(false);
    expect(isCompleteStreetAddress("")).toBe(false);
    expect(isCompleteStreetAddress("3685")).toBe(false);
    expect(isCompleteStreetAddress("3685 W")).toBe(false);
    expect(isCompleteStreetAddress("Hialeah, FL")).toBe(false);
  });
});

describe("streetViewPreviewSrc", () => {
  it("builds the proxy URL only for complete addresses", () => {
    expect(streetViewPreviewSrc("3685 W 85th Path", "Hialeah, FL")).toBe(
      "/api/street-view?address=3685+W+85th+Path&city=Hialeah%2C+FL",
    );
    expect(streetViewPreviewSrc("3685 W 85th Path")).toBe(
      "/api/street-view?address=3685+W+85th+Path",
    );
    expect(streetViewPreviewSrc("3685 W", "Hialeah")).toBeNull();
    expect(streetViewPreviewSrc(undefined)).toBeNull();
  });
});

describe("photoSourceForMetadataStatus", () => {
  it("uses Street View when a panorama exists", () => {
    expect(photoSourceForMetadataStatus("OK")).toBe("streetview");
  });

  it("falls back to satellite when there is no panorama", () => {
    expect(photoSourceForMetadataStatus("ZERO_RESULTS")).toBe("satellite");
    expect(photoSourceForMetadataStatus("NOT_FOUND")).toBe("satellite");
    expect(photoSourceForMetadataStatus(undefined)).toBe("satellite");
  });
});
