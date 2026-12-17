"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { compressImageFile } from "../lib/image";
import { useI18n } from "../lib/i18n";
import { streetViewPreviewSrc } from "../lib/street-view";
import { UploadIcon, XIcon } from "./icons";

/** Wait for the address to settle before spending a Street View lookup. */
const PREVIEW_DEBOUNCE_MS = 600;

export function PhotoInput({
  value,
  onChange,
  label,
  address,
  city,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  /** When set and no photo is uploaded, preview the Street View photo. */
  address?: string;
  city?: string;
}) {
  const { t } = useI18n();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Street View preview: debounced so typing an address does not burn
  // quota, and only for addresses that look complete. The image is
  // display-only — it is never stored as the photo value. Removing an
  // uploaded photo returns to this preview (browser-cached).
  const candidateSrc = streetViewPreviewSrc(address, city);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    src: string;
    status: "loaded" | "failed";
  } | null>(null);

  useEffect(() => {
    if (!candidateSrc || candidateSrc === previewSrc) return;
    const timer = setTimeout(
      () => setPreviewSrc(candidateSrc),
      PREVIEW_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [candidateSrc, previewSrc]);

  const activeSrc =
    previewSrc !== null && previewSrc === candidateSrc ? previewSrc : null;
  const streetLoaded =
    activeSrc !== null &&
    previewState?.src === activeSrc &&
    previewState.status === "loaded";
  const streetFailed =
    activeSrc !== null &&
    previewState?.src === activeSrc &&
    previewState.status === "failed";

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch {
      setError(t("property.photoError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
        {label ?? t("property.photoUpload")}
      </p>

      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          aria-label={t("common.change")}
          className="relative h-20 w-24 shrink-0 overflow-hidden rounded-2xl border border-line bg-parchment focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 disabled:opacity-60"
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : (
            <>
              <span className="flex h-full w-full items-center justify-center text-muted">
                <UploadIcon className="h-6 w-6" />
              </span>
              {activeSrc && !streetFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeSrc}
                  alt=""
                  onLoad={() =>
                    setPreviewState({ src: activeSrc, status: "loaded" })
                  }
                  onError={() =>
                    setPreviewState({ src: activeSrc, status: "failed" })
                  }
                  className={[
                    "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
                    streetLoaded ? "opacity-100" : "opacity-0",
                  ].join(" ")}
                />
              ) : null}
            </>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            onChange={handleFile}
            className="sr-only"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-white/70 px-3.5 text-[11px] font-medium text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 disabled:opacity-60"
            >
              <UploadIcon className="h-3.5 w-3.5 text-olive" />
              {busy ? t("common.saving") : t("common.change")}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-white/70 px-3 text-[11px] text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
              >
                <XIcon className="h-3 w-3" />
                {t("property.removePhoto")}
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[10px] leading-4 text-muted">
            {!value && streetLoaded
              ? t("property.streetPhotoCaption")
              : t("property.photoHint")}
          </p>
          {error && (
            <p role="alert" className="mt-1 text-[11px] leading-4 text-clay">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
