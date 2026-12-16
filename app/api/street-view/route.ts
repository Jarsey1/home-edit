import {
  DailyCap,
  IpRateLimiter,
  PER_IP_HOURLY_LIMIT,
  normalizeAddress,
  parseDailyCap,
  photoSourceForMetadataStatus,
  streetViewEnabled,
} from "../../lib/street-view";

/**
 * Google Street View photo proxy with cost caps.
 *
 * - Kill switch: STREET_VIEW_ENABLED=false
 * - Daily cap: STREET_VIEW_DAILY_CAP (default 300/day per isolate,
 *   ≈9,000/month, inside Google's 10,000 free images/month)
 * - Per-IP soft limit: 60/hour so the public endpoint can't be abused
 * - Free metadata check first; Street View image when a panorama
 *   exists, else a Maps Static satellite aerial (gated/new areas
 *   often have no panorama). Same caps apply to either fetch.
 *   X-Photo-Source header says which one was served.
 * - Image returned with 30-day Cache-Control so browsers/CDN serve
 *   repeat views without re-billing. Nothing is stored in the DB.
 * - Any failure → 404, frontend keeps the house illustration.
 */

const METADATA_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const metadataCache = new Map<string, { at: number; ok: boolean }>();

let dailyCap: DailyCap | null = null;
let dailyCapValue = -1;
const ipLimiter = new IpRateLimiter(PER_IP_HOURLY_LIMIT, 60 * 60 * 1000);

function notFound() {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}

export async function GET(request: Request) {
  if (!streetViewEnabled(process.env.STREET_VIEW_ENABLED)) {
    return notFound();
  }

  const apiKey =
    process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return notFound();

  const params = new URL(request.url).searchParams;
  const address = params.get("address")?.trim() ?? "";
  const city = params.get("city")?.trim() ?? "";
  if (address.length < 5 || address.length > 200 || city.length > 100) {
    return notFound();
  }
  const location = normalizeAddress(address, city);
  if (!location) return notFound();

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  if (!ipLimiter.allow(ip, Date.now())) {
    return new Response(null, { status: 429 });
  }

  const capValue = parseDailyCap(process.env.STREET_VIEW_DAILY_CAP);
  if (!dailyCap || capValue !== dailyCapValue) {
    dailyCap = new DailyCap(capValue);
    dailyCapValue = capValue;
  }

  try {
    // Free metadata check (cached 7 days per address).
    let hasPanorama: boolean;
    const cached = metadataCache.get(location);
    if (cached && Date.now() - cached.at < METADATA_TTL_MS) {
      hasPanorama = cached.ok;
    } else {
      const metaUrl = new URL(
        "https://maps.googleapis.com/maps/api/streetview/metadata",
      );
      metaUrl.searchParams.set("location", location);
      metaUrl.searchParams.set("source", "outdoor");
      metaUrl.searchParams.set("key", apiKey);
      const metaResponse = await fetch(metaUrl, {
        signal: AbortSignal.timeout(5000),
      });
      if (!metaResponse.ok) return notFound();
      const meta = (await metaResponse.json()) as { status?: string };
      hasPanorama = meta.status === "OK";
      metadataCache.set(location, { at: Date.now(), ok: hasPanorama });
      if (metadataCache.size > 1000) {
        const oldest = metadataCache.keys().next().value;
        if (oldest) metadataCache.delete(oldest);
      }
    }
    const source = photoSourceForMetadataStatus(
      hasPanorama ? "OK" : "ZERO_RESULTS",
    );

    // Only billable image fetches count against the daily cap.
    if (!dailyCap.tryConsume(new Date())) {
      return new Response(null, { status: 429 });
    }

    let imageUrl: URL;
    if (source === "streetview") {
      imageUrl = new URL("https://maps.googleapis.com/maps/api/streetview");
      imageUrl.searchParams.set("size", "640x400");
      imageUrl.searchParams.set("location", location);
      imageUrl.searchParams.set("fov", "80");
      imageUrl.searchParams.set("pitch", "5");
      imageUrl.searchParams.set("source", "outdoor");
    } else {
      // No panorama (e.g. gated/new community): satellite aerial
      // centered on the home, pin marks the lot.
      imageUrl = new URL("https://maps.googleapis.com/maps/api/staticmap");
      imageUrl.searchParams.set("center", location);
      imageUrl.searchParams.set("zoom", "19");
      imageUrl.searchParams.set("size", "640x400");
      imageUrl.searchParams.set("maptype", "satellite");
      imageUrl.searchParams.set("markers", `color:red|${location}`);
    }
    imageUrl.searchParams.set("key", apiKey);

    const imageResponse = await fetch(imageUrl, {
      signal: AbortSignal.timeout(5000),
    });
    // Maps Static not enabled yet → 403; illustration shows as before.
    const contentType = imageResponse.headers.get("content-type") ?? "";
    if (!imageResponse.ok || !imageResponse.body || !contentType.startsWith("image/")) {
      return notFound();
    }

    return new Response(imageResponse.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control":
          "public, max-age=2592000, stale-while-revalidate=604800",
        "X-Photo-Source": source,
      },
    });
  } catch (error) {
    console.warn("Street View lookup failed:", error);
    return notFound();
  }
}
