import { describe, expect, it } from "vitest";
import {
  clampSwipeOffset,
  shouldSnapOpen,
  SWIPE_ACTION_WIDTH,
} from "../app/lib/swipe";

describe("shouldSnapOpen", () => {
  it("opens past halfway, closes before it, at rest", () => {
    expect(shouldSnapOpen(-SWIPE_ACTION_WIDTH, 0)).toBe(true);
    expect(shouldSnapOpen(-SWIPE_ACTION_WIDTH / 2, 0)).toBe(true);
    expect(shouldSnapOpen(-SWIPE_ACTION_WIDTH / 2 + 1, 0)).toBe(false);
    expect(shouldSnapOpen(0, 0)).toBe(false);
  });

  it("a fast left flick opens even from a short drag", () => {
    expect(shouldSnapOpen(-20, -0.8)).toBe(true);
  });

  it("a fast right flick closes even from fully open", () => {
    expect(shouldSnapOpen(-SWIPE_ACTION_WIDTH, 0.8)).toBe(false);
  });

  it("a left flick with no real movement does not open", () => {
    expect(shouldSnapOpen(-2, -0.8)).toBe(false);
  });
});

describe("clampSwipeOffset", () => {
  it("never goes right of closed", () => {
    expect(clampSwipeOffset(40)).toBe(0);
  });

  it("allows slight overshoot past the action width", () => {
    expect(clampSwipeOffset(-SWIPE_ACTION_WIDTH - 10)).toBe(
      -SWIPE_ACTION_WIDTH - 10,
    );
    expect(clampSwipeOffset(-500)).toBe(-SWIPE_ACTION_WIDTH - 24);
  });
});
