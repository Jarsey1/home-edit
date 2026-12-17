import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "../lib/support";

export const metadata: Metadata = {
  title: "Terms of Service — The Next Home Edit",
  description: "Terms for using The Next Home Edit.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-6 py-10 text-ink">
      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
        The Next Home Edit
      </p>
      <h1 className="mt-2 font-serif text-[34px] leading-tight">Terms of Service</h1>
      <p className="mt-2 text-[12px] text-muted">Last updated December 16, 2026.</p>

      <div className="mt-6 space-y-5 text-[13px] leading-6 text-ink/85">
        <section>
          <h2 className="font-serif text-[19px] text-ink">The service</h2>
          <p>
            The Next Home Edit helps you organize a home search: wishlists,
            saved homes, evaluations, tour notes, comparisons, and budget
            estimates. By creating an account or continuing with Google or
            email, you agree to these terms and the Privacy Policy.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Your account and data</h2>
          <p>
            Keep your sign-in credentials to yourself; you are responsible for
            activity under your account. The data you enter remains yours. You
            give us permission to store and process it only as needed to run
            the app for you, as described in the Privacy Policy.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Not professional advice</h2>
          <p>
            Match scores, cost estimates, and other figures in the app are
            planning aids based on your inputs and stated assumptions. They
            are not real-estate, legal, tax, insurance, or lending advice,
            and they are not offers or guarantees. Confirm prices, taxes,
            insurance, HOA fees, flood zones, school zoning, and financing
            with qualified professionals and official sources before acting.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Tour requests</h2>
          <p>
            Recording a tour request in the app saves it to your account only.
            It does not contact a seller, listing agent, or anyone else, and
            it does not schedule a showing.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Acceptable use</h2>
          <p>
            Do not misuse the app, attempt to access another user&apos;s data,
            disrupt the service, or upload content you do not have the right
            to use. We may suspend accounts that do.
          </p>
        </section>
        <section>
          <h2 className="font-serif text-[19px] text-ink">Availability and liability</h2>
          <p>
            The app is provided as-is, without warranties. We work to keep it
            available and your data synced, but we do not guarantee
            uninterrupted service or that estimates are error-free. To the
            extent permitted by law, we are not liable for decisions made
            based on app estimates or for indirect or consequential losses.
          </p>
        </section>
        {SUPPORT_EMAIL && (
          <section>
            <h2 className="font-serif text-[19px] text-ink">Contact</h2>
            <p>
              Questions about these terms or the app? Email us at{" "}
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
          <h2 className="font-serif text-[19px] text-ink">Ending use</h2>
          <p>
            You may stop using the app and delete your account at any time in
            Settings. If these terms change materially, we will update this
            page and its date; continued use after an update means you accept
            the revised terms.
          </p>
        </section>
      </div>

      <p className="mt-8 text-[12px] text-muted">
        <Link href="/privacy" className="text-olive underline underline-offset-2">
          Privacy Policy
        </Link>{" "}
        ·{" "}
        <Link href="/" className="text-olive underline underline-offset-2">
          Back to The Next Home Edit
        </Link>
      </p>
    </main>
  );
}
