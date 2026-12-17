"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  BrandStatus,
  brandStatusPrimaryClass,
  brandStatusSecondaryClass,
} from "./components/brand-status";
import { useI18n } from "./lib/i18n";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <BrandStatus
      eyebrow={t("errorPage.eyebrow")}
      title={t("errorPage.title")}
      body={t("errorPage.body")}
    >
      <button
        type="button"
        onClick={() => retry()}
        className={brandStatusPrimaryClass}
      >
        {t("errorPage.retry")}
      </button>
      <Link href="/" className={brandStatusSecondaryClass}>
        {t("errorPage.back")}
      </Link>
    </BrandStatus>
  );
}
