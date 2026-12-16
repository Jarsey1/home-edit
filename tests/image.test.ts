import { describe, expect, it } from "vitest";
import { dataUrlByteSize, MAX_PHOTO_DATA_URL_BYTES } from "../app/lib/image";

describe("photo data URL size", () => {
  it("measures base64 payload bytes", () => {
    // "hello" -> aGVsbG8=
    expect(dataUrlByteSize("data:image/jpeg;base64,aGVsbG8=")).toBe(5);
    expect(dataUrlByteSize("data:image/jpeg;base64,")).toBe(0);
  });
  it("cap stays snapshot-friendly", () => {
    expect(MAX_PHOTO_DATA_URL_BYTES).toBeLessThanOrEqual(1_000_000);
  });
});
