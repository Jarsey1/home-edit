/** Client-side image compression. No uploads, no paid storage service. */

/** Keep compressed photos small enough for Storage + snapshot fallback. */
export const MAX_PHOTO_DATA_URL_BYTES = 900_000;

export function dataUrlByteSize(dataUrl: string): number {
  const payload = dataUrl.split(",", 2)[1] ?? "";
  // Base64 expands bytes by ~4/3; padding trims up to 2 bytes.
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {},
): Promise<string> {
  const maxDimension = options.maxDimension ?? 1400;
  const quality = options.quality ?? 0.78;

  const isHeic = /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!file.type.startsWith("image/") && !isHeic) {
    throw new Error("Not an image");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Image is too large");
  }

  const source = await loadSource(file);
  const sourceWidth = "naturalWidth" in source ? source.naturalWidth : source.width;
  const sourceHeight = "naturalHeight" in source ? source.naturalHeight : source.height;
  if (!sourceWidth || !sourceHeight) throw new Error("Could not load image");

  // Re-encode smaller until under the cap so a detailed photo never bloats
  // the account snapshot when Storage upload falls back to a data URL.
  let dimension = maxDimension;
  let currentQuality = quality;
  let result = "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const scale = Math.min(1, dimension / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not process image");
    context.drawImage(source, 0, 0, width, height);
    result = canvas.toDataURL("image/jpeg", currentQuality);
    if (dataUrlByteSize(result) <= MAX_PHOTO_DATA_URL_BYTES) break;
    dimension = Math.round(dimension * 0.75);
    currentQuality = Math.max(0.5, currentQuality - 0.1);
  }
  if ("close" in source) source.close();
  return result;
}

async function loadSource(file: File): Promise<ImageBitmap | HTMLImageElement> {
  // createImageBitmap honours EXIF orientation (iPhone portrait photos)
  // and decodes HEIC on Safari; fall back to <img> elsewhere.
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to the img path.
    }
  }
  const dataUrl = await readAsDataUrl(file);
  return loadImage(dataUrl);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image"));
    image.src = src;
  });
}
