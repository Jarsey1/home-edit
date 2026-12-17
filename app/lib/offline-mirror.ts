/**
 * Device mirror + queued-save primitives for signed-in accounts.
 *
 * The mirror is a per-user localStorage copy of the private account
 * snapshot payload (the same shape stored in `account_snapshots.data`).
 * It exists so a load failure / offline launch can show the last known
 * workspace instead of replacing the app with an error screen, and so
 * edits made while sync is failing survive a reload until they can be
 * re-saved. It is keyed by owner id and the owner is re-checked on
 * decode: one account's mirror must never load into another account.
 */

export type MirrorEnvelope<T> = {
  version: 1;
  ownerId: string;
  savedAt: string;
  /** True when this copy may contain changes the server has not confirmed. */
  pendingSync: boolean;
  data: T;
};

export function mirrorKey(ownerId: string): string {
  return `next-home-edit:mirror:v1:${encodeURIComponent(ownerId)}`;
}

export function encodeMirror<T>(
  ownerId: string,
  data: T,
  pendingSync: boolean,
  savedAt: string = new Date().toISOString(),
): string {
  const envelope: MirrorEnvelope<T> = {
    version: 1,
    ownerId,
    savedAt,
    pendingSync,
    data,
  };
  return JSON.stringify(envelope);
}

export function decodeMirror<T>(
  raw: string | null | undefined,
  expectedOwnerId: string,
): MirrorEnvelope<T> | null {
  if (!raw || !expectedOwnerId) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const envelope = parsed as Partial<MirrorEnvelope<T>>;
  if (envelope.version !== 1) return null;
  // Ownership guard: a mirror written for another account is not ours,
  // even if it somehow ended up under this key.
  if (envelope.ownerId !== expectedOwnerId) return null;
  if (!("data" in envelope) || envelope.data === undefined) return null;
  return {
    version: 1,
    ownerId: envelope.ownerId,
    savedAt: typeof envelope.savedAt === "string" ? envelope.savedAt : "",
    pendingSync: envelope.pendingSync === true,
    data: envelope.data as T,
  };
}

/**
 * Photo data URLs are the only part of a snapshot that can blow the
 * localStorage quota. When a full mirror write fails, retry once with
 * inline photos dropped (stored photos keep their `photoPath`, so the
 * signed-URL refresh can restore them after the next successful load).
 */
export function stripInlinePhotos<T>(payload: T): T {
  if (!payload || typeof payload !== "object") return payload;
  const strip = (entry: unknown): unknown => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return entry;
    }
    const record = entry as Record<string, unknown>;
    if (typeof record.photo === "string" && record.photo.startsWith("data:")) {
      return { ...record, photo: null };
    }
    return entry;
  };
  const root = payload as Record<string, unknown>;
  const next: Record<string, unknown> = { ...root };
  if (Array.isArray(root.homes)) next.homes = root.homes.map(strip);
  if (root.details && typeof root.details === "object") {
    next.details = Object.fromEntries(
      Object.entries(root.details as Record<string, unknown>).map(
        ([id, detail]) => [id, strip(detail)],
      ),
    );
  }
  return next as T;
}

/** Reject if `promise` has not settled within `ms`. The underlying
 * operation is not cancelled; callers must ignore a late result. */
export function withTimeout<T>(
  promise: PromiseLike<T>,
  ms: number,
  label = "operation",
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export type QueuedSaverStatus = "idle" | "saving" | "failed";

/**
 * Coalescing save queue for whole-snapshot writes.
 *
 * - `enqueue` while a save is in flight keeps only the newest value;
 *   it is saved as soon as the in-flight save succeeds.
 * - A failed save keeps the newest unsaved value and stops (no hot
 *   retry loop). `retry()` re-saves it; `enqueue` of a newer value
 *   also attempts immediately, since it supersedes the failed one.
 * - `onSuccess` fires per confirmed value, `onFailure` per failure.
 */
export class QueuedSaver<T> {
  private inFlight: T | null = null;
  private queued: T | null = null;
  private hasQueued = false;
  private failedValue: T | null = null;
  private hasFailed = false;
  status: QueuedSaverStatus = "idle";

  constructor(
    private readonly save: (value: T) => Promise<void>,
    private readonly hooks: {
      onSuccess?: (value: T) => void;
      onFailure?: (value: T, error: unknown) => void;
      onStatus?: (status: QueuedSaverStatus) => void;
    } = {},
  ) {}

  private setStatus(status: QueuedSaverStatus) {
    this.status = status;
    this.hooks.onStatus?.(status);
  }

  /** Newest value the server has not confirmed, if any. */
  get pendingValue(): T | null {
    if (this.hasQueued) return this.queued;
    if (this.hasFailed) return this.failedValue;
    return this.inFlight;
  }

  get hasPending(): boolean {
    return this.hasQueued || this.hasFailed || this.inFlight !== null;
  }

  enqueue(value: T): void {
    if (this.inFlight !== null) {
      this.queued = value;
      this.hasQueued = true;
      return;
    }
    // A newer value supersedes a previously failed one.
    this.failedValue = null;
    this.hasFailed = false;
    void this.run(value);
  }

  /** Re-save the failed value. Returns false when there is nothing to retry. */
  retry(): boolean {
    if (this.inFlight !== null) return true; // already trying
    if (!this.hasFailed) return false;
    const value = this.failedValue as T;
    this.failedValue = null;
    this.hasFailed = false;
    void this.run(value);
    return true;
  }

  private async run(value: T): Promise<void> {
    this.inFlight = value;
    this.setStatus("saving");
    try {
      await this.save(value);
    } catch (error) {
      this.inFlight = null;
      // Keep the newest unsaved value for an explicit retry.
      if (this.hasQueued) {
        this.failedValue = this.queued;
        this.queued = null;
        this.hasQueued = false;
      } else {
        this.failedValue = value;
      }
      this.hasFailed = true;
      this.setStatus("failed");
      this.hooks.onFailure?.(this.failedValue as T, error);
      return;
    }
    this.inFlight = null;
    this.hooks.onSuccess?.(value);
    if (this.hasQueued) {
      const next = this.queued as T;
      this.queued = null;
      this.hasQueued = false;
      void this.run(next);
      return;
    }
    this.setStatus("idle");
  }
}
