import { ImageResponse } from "next/og";

export const alt =
  "The Next Home Edit — add homes you're considering; we score them against your must-haves and true monthly cost. No listings, no agents.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Branded share card for link previews (iMessage, WhatsApp, social).
 * Generated at build time; colors match the app theme in globals.css.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#fbf8f3",
          color: "#24221f",
          padding: "64px 96px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 96,
            height: 96,
            borderRadius: 9999,
            backgroundColor: "#3a4936",
            color: "#fbf8f3",
          }}
        >
          <svg
            width="52"
            height="52"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fbf8f3"
            strokeWidth="1.5"
          >
            <path d="M3.5 10.4 12 3.5l8.5 6.9" />
            <path d="M5.5 9.2V20a.8.8 0 0 0 .8.8h4.1v-6.2h3.2v6.2h4.1a.8.8 0 0 0 .8-.8V9.2" />
          </svg>
        </div>
        <div
          style={{
            marginTop: 36,
            fontSize: 24,
            letterSpacing: 6,
            textTransform: "uppercase",
            color: "#6b675e",
          }}
        >
          Private home search
        </div>
        <div
          style={{
            marginTop: 16,
            fontSize: 84,
            fontWeight: 600,
            letterSpacing: -2,
            lineHeight: 1.05,
          }}
        >
          The Next Home Edit
        </div>
        <div
          style={{
            marginTop: 28,
            maxWidth: 900,
            fontSize: 34,
            lineHeight: 1.35,
            color: "#6b675e",
          }}
        >
          Add homes you&apos;re considering — we score them against your
          must-haves and true monthly cost.
        </div>
        <div
          style={{
            marginTop: 36,
            display: "flex",
            padding: "14px 32px",
            borderRadius: 9999,
            backgroundColor: "#f3eee6",
            border: "2px solid #e4dbcd",
            fontSize: 28,
            fontWeight: 600,
            color: "#3a4936",
          }}
        >
          No listings. No agents.
        </div>
      </div>
    ),
    { ...size },
  );
}
