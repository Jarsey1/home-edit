"use client";

import Link from "next/link";
import {
  BrandStatus,
  brandStatusPrimaryClass,
} from "./components/brand-status";
import { useI18n } from "./lib/i18n";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <BrandStatus
      eyebrow={t("notFound.eyebrow")}
      title={t("notFound.title")}
      body={t("notFound.body")}
    >
      <Link href="/" className={brandStatusPrimaryClass}>
        {t("notFound.back")}
      </Link>
    </BrandStatus>
  );
}
