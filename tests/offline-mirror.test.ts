import { describe, expect, it, vi } from "vitest";
import {
  decodeMirror,
  encodeMirror,
  mirrorKey,
  QueuedSaver,
  stripInlinePhotos,
  withTimeout,
} from "../app/lib/offline-mirror";
import {
  buildCompareShareText,
  buildHomeShareText,
  shareOrCopy,
} from "../app/lib/share-summary";

describe("device mirror envelope", () => {
  it("round-trips a payload for its owner", () => {
    const raw = encodeMirror("user-a", { homes: [1] }, true, "2026-12-16");
    expect(decodeMirror(raw, "user-a")).toEqual({
      version: 1,
      ownerId: "user-a",
      savedAt: "2026-12-16",
      pendingSync: true,
      data: { homes: [1] },
    });
  });

  it("never loads another account's mirror", () => {
    const raw = encodeMirror("user-a", { homes: [] }, false);
    expect(decodeMirror(raw, "user-b")).toBeNull();
    expect(mirrorKey("user-a")).not.toBe(mirrorKey("user-b"));
    expect(mirrorKey("a/b")).toContain("a%2Fb");
  });

  it("rejects malformed or wrong-version mirrors", () => {
    expect(decodeMirror(null, "user-a")).toBeNull();
    expect(decodeMirror("not json", "user-a")).toBeNull();
    expect(decodeMirror("[1,2]", "user-a")).toBeNull();
    expect(
      decodeMirror(
        JSON.stringify({ version: 2, ownerId: "user-a", data: {} }),
        "user-a",
      ),
    ).toBeNull();
    expect(
      decodeMirror(
        JSON.stringify({ version: 1, ownerId: "user-a" }),
        "user-a",
      ),
    ).toBeNull();
  });

  it("strips only inline photo data URLs for the quota fallback", () => {
    const payload = {
      homes: [
        { id: "1", photo: "data:image/jpeg;base64,abc", photoPath: null },
        { id: "2", photo: "https://example.com/p.jpg", photoPath: "u/2" },
      ],
      details: {
        "1": { photo: "data:image/png;base64,xyz" },
        "2": { photo: null },
      },
    };
    const stripped = stripInlinePhotos(payload);
    expect(stripped.homes[0].photo).toBeNull();
    expect(stripped.homes[1].photo).toBe("https://example.com/p.jpg");
    expect(stripped.details["1"].photo).toBeNull();
    // Original untouched.
    expect(payload.homes[0].photo).toContain("data:");
  });
});

describe("withTimeout", () => {
  it("resolves a fast promise and rejects a hung one", async () => {
    await expect(withTimeout(Promise.resolve(3), 1000)).resolves.toBe(3);
    await expect(
      withTimeout(new Promise(() => {}), 10, "getSession"),
    ).rejects.toThrow("getSession timed out");
  });
});

describe("QueuedSaver", () => {
  it("coalesces values enqueued during a save to the newest", async () => {
    const saved: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const saver = new QueuedSaver<number>(async (value) => {
      if (value === 1) await gate;
      saved.push(value);
    });
    saver.enqueue(1);
    saver.enqueue(2);
    saver.enqueue(3);
    release();
    await vi.waitFor(() => expect(saver.status).toBe("idle"));
    expect(saved).toEqual([1, 3]);
    expect(saver.hasPending).toBe(false);
  });

  it("keeps the failed value for retry and does not loop", async () => {
    let attempts = 0;
    const failures: number[] = [];
    const saver = new QueuedSaver<number>(
      async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("offline");
      },
      { onFailure: (value) => failures.push(value) },
    );
    saver.enqueue(7);
    await vi.waitFor(() => expect(saver.status).toBe("failed"));
    expect(failures).toEqual([7]);
    expect(saver.pendingValue).toBe(7);
    expect(attempts).toBe(1);

    expect(saver.retry()).toBe(true);
    await vi.waitFor(() => expect(saver.status).toBe("idle"));
    expect(attempts).toBe(2);
    expect(saver.retry()).toBe(false);
  });

  it("a newer enqueue supersedes a failed value", async () => {
    const saved: number[] = [];
    let failFirst = true;
    const saver = new QueuedSaver<number>(async (value) => {
      if (failFirst) {
        failFirst = false;
        throw new Error("offline");
      }
      saved.push(value);
    });
    saver.enqueue(1);
    await vi.waitFor(() => expect(saver.status).toBe("failed"));
    saver.enqueue(2);
    await vi.waitFor(() => expect(saver.status).toBe("idle"));
    expect(saved).toEqual([2]);
  });

  it("failure keeps the newest queued value, not the in-flight one", async () => {
    let release!: (error: Error) => void;
    const gate = new Promise<void>((_resolve, reject) => {
      release = reject;
    });
    const saver = new QueuedSaver<number>(async (value) => {
      if (value === 1) await gate;
    });
    saver.enqueue(1);
    saver.enqueue(2);
    release(new Error("offline"));
    await vi.waitFor(() => expect(saver.status).toBe("failed"));
    expect(saver.pendingValue).toBe(2);
  });
});

describe("share summary", () => {
  const home = {
    address: "123 Palm Lane",
    city: "Miami, FL 33137",
    matchPercent: 82.4,
    monthlyCost: 4850.6,
    price: 850_000,
  };

  it("builds an EN summary with address, match, monthly cost and app link", () => {
    const text = buildHomeShareText(home, "https://example.com", "en");
    expect(text).toContain("123 Palm Lane, Miami, FL 33137");
    expect(text).toContain("82% match");
    expect(text).toContain("$4,851/mo");
    expect(text).toContain("https://example.com");
  });

  it("builds an ES comparison and is honest about unknown values", () => {
    const text = buildCompareShareText(
      [
        home,
        {
          address: "9 Oak St",
          city: null,
          matchPercent: null,
          monthlyCost: null,
          price: null,
        },
      ],
      "https://example.com",
      "es",
    );
    expect(text).toContain("Comparando casas");
    expect(text).toContain("82% de coincidencia");
    expect(text).toContain("Coincidencia aún sin evaluar");
    expect(text).toContain("Costo mensual aún sin estimar");
  });

  it("marks disqualified homes instead of a match percent", () => {
    const text = buildHomeShareText(
      { ...home, disqualified: true },
      "https://example.com",
      "en",
    );
    expect(text).toContain("Confirmed dealbreaker");
    expect(text).not.toContain("% match");
  });

  it("prefers Web Share, falls back to clipboard, respects dismissal", async () => {
    const copied: string[] = [];
    const clipboard = {
      writeText: async (text: string) => {
        copied.push(text);
      },
    };
    await expect(
      shareOrCopy("hi", "t", { share: async () => {}, clipboard }),
    ).resolves.toBe("shared");
    expect(copied).toEqual([]);

    await expect(shareOrCopy("hi", "t", { clipboard })).resolves.toBe(
      "copied",
    );
    expect(copied).toEqual(["hi"]);

    const abort = new Error("dismissed");
    abort.name = "AbortError";
    await expect(
      shareOrCopy("hi", "t", {
        share: async () => {
          throw abort;
        },
        clipboard,
      }),
    ).resolves.toBe("cancelled");
    expect(copied).toEqual(["hi"]); // no copy after dismissal

    await expect(
      shareOrCopy("hi", "t", {
        share: async () => {
          throw new Error("boom");
        },
        clipboard,
      }),
    ).resolves.toBe("copied");
  });
});
