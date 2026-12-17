import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "../lib/support";

export const metadata: Metadata = {
  title: "Privacy Policy — The Next Home Edit",
  description: "How The Next Home Edit handles your account and home-search data.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-6 py-10 text-ink">
      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
        The Next Home Edit
      </p>
      <h1 className="mt-2 font-serif text-[34px] leading-tight">Privacy Policy</h1>
      <p className="mt-2 text-[12px] text-muted">Last updated December 16, 2026.</p>

      <div className="mt-6 space-y-5 text-[13px] leading-6 text-ink/85">
        <section>
          <h2 className="font-serif text-[19px] text-ink">What we store</h2>
          <p>
            Your account email and display name, plus the home-search data you
            enter: wishlists and preferences, saved homes and their details,
            photos you upload, evaluations, tour notes, and budget scenarios.
            This data is private to your account and is not shown to other
            users.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">How it is used</h2>
          <p>
            Only to run the app for you: signing you in, syncing your data
            across your devices, scoring homes against your wishlist, and
            estimating monthly costs. We do not sell your personal data, and
            we do not use it for advertising.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Service providers</h2>
          <p>
            We use Supabase for authentication, database, and private photo
            storage, and Cloudflare to host the app. If you sign in with
            Google, Google confirms your identity to us; we receive your email
            address and basic profile name, not your Google password.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">
            Addresses you type
          </h2>
          <p>
            When you search for or save a home, the address you type is sent
            to the lookup providers below so they can answer that lookup.
            They receive the address text needed for the request — not your
            wishlist, notes, evaluations, budget, or account email.
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Google Places</strong> — address autocomplete
              suggestions as you type.
            </li>
            <li>
              <strong>Photon</strong> (OpenStreetMap-based) — fallback
              address autocomplete when Google Places is unavailable.
            </li>
            <li>
              <strong>Miami-Dade County public records</strong> — parcel
              facts (such as beds, baths, square footage, and year built)
              for addresses in Miami-Dade County.
            </li>
            <li>
              <strong>RentCast</strong> — fallback property facts when the
              county records have no match.
            </li>
            <li>
              <strong>Google Street View Static and Maps Static</strong> —
              the street-level or satellite photo shown for a saved home.
            </li>
          </ul>
          <p className="mt-2">
            Each provider handles the address under its own privacy policy.
            If you do not want an address sent to these providers, do not
            search for or save that home in the app.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Your choices</h2>
          <p>
            You can edit or delete individual homes, wishlists, and notes in
            the app at any time. Settings includes a delete-account option
            that permanently removes your sign-in account and its wishlists,
            property details, photos, evaluations, notes, and budget
            scenarios.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Estimates and data accuracy</h2>
          <p>
            Match scores, monthly-cost estimates, and any neighborhood
            information are planning aids based on data you enter and stated
            assumptions. They are not appraisals, loan offers, or guarantees
            about a property. Verify important facts with the listing, seller,
            lender, and local authorities before making decisions.
          </p>
        </section>
        {SUPPORT_EMAIL && (
          <section>
            <h2 className="font-serif text-[19px] text-ink">Contact</h2>
            <p>
              Questions about this policy or your data? Email us at{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-olive underline underline-offset-2"
              >
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        )}
        <section>
          <h2 className="font-serif text-[19px] text-ink">Changes</h2>
          <p>
            If this policy changes materially, we will update this page and
            its date. Continued use of the app after an update means you
            accept the revised policy.
          </p>
        </section>
      </div>

      <p className="mt-8 text-[12px] text-muted">
        <Link href="/terms" className="text-olive underline underline-offset-2">
          Terms of Service
        </Link>{" "}
        ·{" "}
        <Link href="/" className="text-olive underline underline-offset-2">
          Back to The Next Home Edit
        </Link>
      </p>
    </main>
  );
}
