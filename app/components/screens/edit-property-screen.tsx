"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useAppData } from "../../lib/app-data";
import { formatLotSize, type Home } from "../../lib/homes";
import {
  translateRequirementName,
  translateWishlistText,
  useI18n,
} from "../../lib/i18n";
import { customFeatureKeys, parseLotAcres } from "../../lib/property-facts";
import {
  formatMoneyInput,
  isMoneyFeatureKey,
  parseMoneyInput,
} from "../../lib/money-input";
import { parseNumericInput, validateHomeDraft } from "../../lib/validation";
import {
  FEATURE_BY_KEY,
  type FactValue,
  type PropertyFacts,
  type TourStatus,
} from "../../lib/v2-types";
import { BackButton } from "../back-button";
import { FieldError } from "../field-error";
import { MoneyInput } from "../money-input";
import { PhotoInput } from "../photo-input";
import { CheckIcon } from "../icons";

const fieldClass =
  "w-full rounded-2xl border border-line bg-white/60 px-4 py-3 text-[13px] text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-olive/35 focus:ring-2 focus:ring-olive/15";

const OPTIONAL_FACT_KEYS = [
  "floodZone",
  "walkScore",
  "schoolRating",
  "commuteMinutes",
] as const;

const CORE_FACT_KEYS = new Set([
  "price",
  "beds",
  "baths",
  "sqft",
  "hoa",
  "garageCars",
  "lotAcres",
  "yearBuilt",
  "city",
  "excludedCity",
  "monthlyOwnershipCost",
  "propertyType",
  "pool",
  "gated",
]);

/**
 * Numeric matching-fact field. Keeps invalid text in place with an inline
 * error instead of silently clearing the fact to unknown; blank is unknown.
 */
function FactNumberInput({
  featureKey,
  label,
  value,
  onChange,
}: {
  featureKey: string;
  label: string;
  value: FactValue;
  onChange: (value: FactValue) => void;
}) {
  const { t } = useI18n();
  const isMoney = isMoneyFeatureKey(featureKey);
  const display =
    typeof value === "number"
      ? isMoney
        ? formatMoneyInput(value)
        : String(value)
      : value === null || value === undefined
        ? ""
        : String(value);
  const [text, setText] = useState(display);
  const [editing, setEditing] = useState(false);
  const [syncedDisplay, setSyncedDisplay] = useState(display);

  if (display !== syncedDisplay) {
    setSyncedDisplay(display);
    if (!editing) setText(display);
  }

  const parsed = isMoney ? parseMoneyInput(text) : parseNumericInput(text);
  const showError = text.trim() !== "" && parsed.value === null;
  const errorId = `fact-${featureKey}-error`;
  const className = `${fieldClass} mt-1.5`;

  function handleChange(next: string) {
    setText(next);
    const result = isMoney ? parseMoneyInput(next) : parseNumericInput(next);
    if (result.empty) onChange(null);
    else if (result.value !== null) onChange(result.value);
    // Invalid: leave the stored fact alone until the text is fixed/blanked.
  }

  return (
    <>
      {isMoney ? (
        <MoneyInput
          id={`fact-${featureKey}`}
          name={`fact-${featureKey}`}
          data-feature-key={featureKey}
          value={text}
          onValueChange={handleChange}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          className={className}
          aria-label={label}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? errorId : undefined}
        />
      ) : (
        <input
          id={`fact-${featureKey}`}
          name={`fact-${featureKey}`}
          autoComplete="off"
          data-feature-key={featureKey}
          value={text}
          onChange={(event) => handleChange(event.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          type="text"
          inputMode="decimal"
          className={className}
          aria-label={label}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? errorId : undefined}
        />
      )}
      {showError && (
        <FieldError id={errorId} className="mt-1">
          {t("edit.invalid")}
        </FieldError>
      )}
    </>
  );
}

export function EditPropertyScreen({
  home,
  onBack,
  focusFeatureKey = null,
}: {
  home: Home;
  onBack: () => void;
  focusFeatureKey?: string | null;
}) {
  const { updateHome, activeRequirements, accountSynced } = useAppData();
  const { t, locale } = useI18n();

  const [address, setAddress] = useState(home.address);
  const [city, setCity] = useState(home.city);
  const [price, setPrice] = useState(
    home.price > 0 ? formatMoneyInput(home.price) : "",
  );
  const [beds, setBeds] = useState(home.beds > 0 ? String(home.beds) : "");
  const [baths, setBaths] = useState(home.baths > 0 ? String(home.baths) : "");
  const [sqft, setSqft] = useState(home.sqft > 0 ? String(home.sqft) : "");
  const [lotAcres, setLotAcres] = useState(() => {
    const acres = parseLotAcres(home.lot);
    return acres === null ? "" : String(acres);
  });
  const [garageCars, setGarageCars] = useState(
    home.garage.replace(/[^0-9.]/g, "") || "",
  );
  const [hoa, setHoa] = useState(
    home.hoa > 0 ? formatMoneyInput(home.hoa) : "",
  );
  const [yearBuilt, setYearBuilt] = useState(
    home.yearBuilt > 0 ? String(home.yearBuilt) : "",
  );
  const [type, setType] = useState(home.type || "Single family");
  const [description, setDescription] = useState(home.description);
  const [listingUrl, setListingUrl] = useState(home.listingUrl ?? "");
  const [photo, setPhoto] = useState<string | null>(home.photo ?? null);
  const [notes, setNotes] = useState(home.notes ?? "");
  const [tourDate, setTourDate] = useState(home.tourDate ?? "");
  const [tourStatus, setTourStatus] = useState<TourStatus>(
    home.tourStatus ?? "none",
  );
  const [facts, setFacts] = useState<PropertyFacts>(() => {
    const initial = { ...(home.facts ?? {}) };
    if (!Object.prototype.hasOwnProperty.call(initial, "pool")) {
      initial.pool = home.pool;
    }
    if (!Object.prototype.hasOwnProperty.call(initial, "gated")) {
      initial.gated = home.gated;
    }
    return initial;
  });
  const [saveResult, setSaveResult] = useState<
    "idle" | "saving" | "shared" | "local" | "partial" | "account"
  >("idle");
  const [confirmSuspicious, setConfirmSuspicious] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);

  useEffect(() => {
    if (!focusFeatureKey) return;
    const alias =
      focusFeatureKey === "excludedCity"
        ? "city"
        : focusFeatureKey === "monthlyOwnershipCost"
          ? "price"
          : focusFeatureKey;
    // Wait for the previous sheet to release the body scroll lock, then bring
    // the exact fact into view and focus it.
    const timer = window.setTimeout(() => {
      const target = Array.from(
        document.querySelectorAll<HTMLElement>("[data-feature-key]"),
      ).find((element) => element.dataset.featureKey === alias);
      if (!target) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusFeatureKey]);

  const draft = {
    price,
    beds,
    baths,
    sqft,
    hoa,
    garageCars,
    yearBuilt,
    lotAcres,
    listingUrl,
  };
  const validation = validateHomeDraft(draft);
  const errors = validation.errors;

  const snapshot = JSON.stringify({
    address,
    city,
    price,
    beds,
    baths,
    sqft,
    lotAcres,
    garageCars,
    hoa,
    yearBuilt,
    type,
    description,
    listingUrl,
    photo,
    notes,
    tourDate,
    tourStatus,
    facts,
  });
  if (savedSnapshot === null) setSavedSnapshot(snapshot);
  const dirty = savedSnapshot !== null && snapshot !== savedSnapshot;

  const featureInputs = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; kind: "number" | "boolean" | "text" }
    >();
    for (const requirement of activeRequirements) {
      if (CORE_FACT_KEYS.has(requirement.featureKey)) continue;
      const feature = FEATURE_BY_KEY[requirement.featureKey];
      map.set(requirement.featureKey, {
        key: requirement.featureKey,
        label: requirement.name,
        kind:
          feature?.kind ??
          (requirement.type === "yes"
            ? "boolean"
            : requirement.type === "text" || requirement.type === "exclude"
              ? "text"
              : "number"),
      });
    }
    for (const custom of customFeatureKeys(activeRequirements)) {
      if (!map.has(custom.key)) {
        map.set(custom.key, { key: custom.key, label: custom.label, kind: "text" });
      }
    }
    for (const key of OPTIONAL_FACT_KEYS) {
      if (map.has(key)) continue;
      const feature = FEATURE_BY_KEY[key];
      if (feature) {
        map.set(key, {
          key,
          label: feature.label,
          kind: feature.kind,
        });
      }
    }
    return [...map.values()];
  }, [activeRequirements]);

  function factValue(key: string): FactValue {
    const value = facts[key];
    return value === undefined ? null : value;
  }

  function setFact(key: string, value: FactValue) {
    setFacts((current) => ({ ...current, [key]: value }));
    setSaveResult("idle");
  }

  async function save(confirm = false) {
    if (!address.trim() || !validation.valid || saveResult === "saving") return;
    if (validation.suspiciousPrice && !confirm) {
      setConfirmSuspicious(true);
      return;
    }

    const pool = facts.pool;
    const gated = facts.gated;
    const lot =
      validation.values.lotAcres !== null
        ? formatLotSize(validation.values.lotAcres * 43_560)
        : "";

    setSaveResult("saving");
    const snapshotAtSave = snapshot;
    const result = await updateHome(home.id, {
      address: address.trim(),
      city: city.trim(),
      price: validation.values.price ?? 0,
      beds: validation.values.beds ?? 0,
      baths: validation.values.baths ?? 0,
      sqft: validation.values.sqft ?? 0,
      lot,
      garage:
        validation.values.garageCars !== null
          ? `${validation.values.garageCars} ${validation.values.garageCars === 1 ? "car" : "cars"}`
          : "",
      hoa: validation.values.hoa ?? 0,
      yearBuilt: validation.values.yearBuilt ?? 0,
      type: type.trim() || "Single family",
      description: description.trim(),
      pool: pool === true,
      gated: gated === true,
      listingUrl: validation.values.listingUrl,
      photo,
      notes: notes.trim(),
      facts: {
        ...facts,
        pool: pool === true ? true : pool === false ? false : null,
        gated: gated === true ? true : gated === false ? false : null,
        garageCars: validation.values.garageCars,
        hoa: validation.values.hoa,
        lotAcres: validation.values.lotAcres,
      },
      tourDate: tourDate || null,
      tourStatus: tourDate
        ? tourStatus === "none"
          ? "scheduled"
          : tourStatus
        : "none",
    });
    setConfirmSuspicious(false);
    setSavedSnapshot(snapshotAtSave);
    if (accountSynced) {
      setSaveResult("account");
      window.setTimeout(onBack, 900);
      return;
    }
    if (!result.home) {
      setSaveResult("local");
      return;
    }
    if (!result.details) {
      setSaveResult("partial");
      return;
    }
    setSaveResult("shared");
    window.setTimeout(onBack, 900);
  }

  function handleBack() {
    if (dirty && !window.confirm(t("common.unsavedChanges"))) return;
    onBack();
  }

  function errorText(key: keyof typeof errors) {
    if (!errors[key]) return "";
    return errors[key] === "negative"
      ? t("edit.negative")
      : errors[key] === "url"
        ? t("edit.invalidUrl")
        : t("edit.invalid");
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-start gap-3 px-6 pt-8">
        <BackButton onClick={handleBack} label={t("common.goBack")} />
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
            {t("edit.eyebrow")}
          </p>
          <h1 className="mt-1 font-serif text-[31px] leading-none tracking-[-0.02em] text-ink">
            {t("edit.title")}
          </h1>
        </div>
      </header>

      <form
        className="px-6 pb-10 pt-4"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <p className="text-[12px] leading-5 text-muted">{t("edit.intro")}</p>

        <div className="mt-4 rounded-[24px] border border-line bg-white/50 p-4">
          <PhotoInput value={photo} onChange={setPhoto} address={address} city={city} />
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="edit-address" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("edit.address")}
            </label>
            <input
              id="edit-address"
              name="street-address"
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                setSaveResult("idle");
              }}
              className={`${fieldClass} mt-2`}
              autoComplete="street-address"
              aria-invalid={!address.trim() || undefined}
              aria-describedby={
                !address.trim() ? "edit-address-error" : undefined
              }
            />
            {!address.trim() && (
              <FieldError id="edit-address-error" className="mt-1">
                {t("edit.addressRequired")}
              </FieldError>
            )}
          </div>

          <div>
            <label htmlFor="edit-city" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("edit.city")}
            </label>
            <input
              id="edit-city"
              name="city"
              autoComplete="address-level2"
              data-feature-key="city"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              className={`${fieldClass} mt-2`}
            />
          </div>

          <label className="block">
            <span className="text-[10px] text-muted">{t("edit.price")}</span>
            <MoneyInput
              id="edit-price"
              name="price"
              data-feature-key="price"
              value={price}
              onValueChange={setPrice}
              className={`${fieldClass} mt-1.5`}
              aria-label={t("edit.price")}
              aria-invalid={errors.price ? true : undefined}
              aria-describedby={errors.price ? "edit-price-error" : undefined}
            />
            {errorText("price") && (
              <FieldError id="edit-price-error" className="mt-1">
                {errorText("price")}
              </FieldError>
            )}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.beds")}</span>
              <input
                id="edit-beds"
                data-feature-key="beds"
                value={beds}
                onChange={(event) => setBeds(event.target.value)}
                name="beds"
                autoComplete="off"
                type="text"
                inputMode="numeric"
                aria-invalid={errors.beds ? true : undefined}
                aria-describedby={
                  errors.beds ? "edit-beds-error" : undefined
                }
                className={`${fieldClass} mt-1.5`}
              />
              {errorText("beds") && (
                <FieldError id="edit-beds-error" className="mt-1">
                  {errorText("beds")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.baths")}</span>
              <input
                id="edit-baths"
                data-feature-key="baths"
                value={baths}
                onChange={(event) => setBaths(event.target.value)}
                name="baths"
                autoComplete="off"
                type="text"
                inputMode="decimal"
                aria-invalid={errors.baths ? true : undefined}
                aria-describedby={
                  errors.baths ? "edit-baths-error" : undefined
                }
                className={`${fieldClass} mt-1.5`}
              />
              {errorText("baths") && (
                <FieldError id="edit-baths-error" className="mt-1">
                  {errorText("baths")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.sqft")}</span>
              <input
                id="edit-sqft"
                data-feature-key="sqft"
                value={sqft}
                onChange={(event) => setSqft(event.target.value)}
                name="sqft"
                autoComplete="off"
                type="text"
                inputMode="numeric"
                aria-invalid={errors.sqft ? true : undefined}
                aria-describedby={
                  errors.sqft ? "edit-sqft-error" : undefined
                }
                className={`${fieldClass} mt-1.5`}
              />
              {errorText("sqft") && (
                <FieldError id="edit-sqft-error" className="mt-1">
                  {errorText("sqft")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.lotAcres")}</span>
              <input
                id="edit-lot-acres"
                data-feature-key="lotAcres"
                value={lotAcres}
                onChange={(event) => setLotAcres(event.target.value)}
                name="lot-acres"
                autoComplete="off"
                type="text"
                inputMode="decimal"
                aria-invalid={errors.lotAcres ? true : undefined}
                aria-describedby={
                  errors.lotAcres ? "edit-lot-acres-error" : undefined
                }
                className={`${fieldClass} mt-1.5`}
              />
              {errorText("lotAcres") && (
                <FieldError id="edit-lot-acres-error" className="mt-1">
                  {errorText("lotAcres")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.garage")}</span>
              <input
                id="edit-garage"
                data-feature-key="garageCars"
                value={garageCars}
                onChange={(event) => setGarageCars(event.target.value)}
                name="garage"
                autoComplete="off"
                type="text"
                inputMode="numeric"
                aria-invalid={errors.garageCars ? true : undefined}
                aria-describedby={
                  errors.garageCars ? "edit-garage-error" : undefined
                }
                className={`${fieldClass} mt-1.5`}
              />
              {errorText("garageCars") && (
                <FieldError id="edit-garage-error" className="mt-1">
                  {errorText("garageCars")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.hoa")}</span>
              <MoneyInput
                id="edit-hoa"
                name="hoa"
                data-feature-key="hoa"
                value={hoa}
                onValueChange={setHoa}
                className={`${fieldClass} mt-1.5`}
                aria-label={t("edit.hoa")}
                aria-invalid={errors.hoa ? true : undefined}
                aria-describedby={errors.hoa ? "edit-hoa-error" : undefined}
              />
              {errorText("hoa") && (
                <FieldError id="edit-hoa-error" className="mt-1">
                  {errorText("hoa")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.yearBuilt")}</span>
              <input
                id="edit-year-built"
                data-feature-key="yearBuilt"
                value={yearBuilt}
                onChange={(event) => setYearBuilt(event.target.value)}
                name="year-built"
                autoComplete="off"
                type="text"
                inputMode="numeric"
                aria-invalid={errors.yearBuilt ? true : undefined}
                aria-describedby={
                  errors.yearBuilt ? "edit-year-built-error" : undefined
                }
                className={`${fieldClass} mt-1.5`}
              />
              {errorText("yearBuilt") && (
                <FieldError id="edit-year-built-error" className="mt-1">
                  {errorText("yearBuilt")}
                </FieldError>
              )}
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.propertyType")}</span>
              <input
                id="edit-property-type"
                name="property-type"
                autoComplete="off"
                data-feature-key="propertyType"
                value={type}
                onChange={(event) => setType(event.target.value)}
                className={`${fieldClass} mt-1.5`}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.pool")}</span>
              <select
                id="edit-pool"
                name="pool"
                data-feature-key="pool"
                value={factValue("pool") === true ? "yes" : factValue("pool") === false ? "no" : "unknown"}
                onChange={(event) =>
                  setFact(
                    "pool",
                    event.target.value === "yes"
                      ? true
                      : event.target.value === "no"
                        ? false
                        : null,
                  )
                }
                className={`${fieldClass} mt-1.5 appearance-none`}
              >
                <option value="unknown">{t("common.notSure")}</option>
                <option value="yes">{t("common.yes")}</option>
                <option value="no">{t("common.no")}</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] text-muted">{t("edit.gated")}</span>
              <select
                id="edit-gated"
                name="gated"
                data-feature-key="gated"
                value={factValue("gated") === true ? "yes" : factValue("gated") === false ? "no" : "unknown"}
                onChange={(event) =>
                  setFact(
                    "gated",
                    event.target.value === "yes"
                      ? true
                      : event.target.value === "no"
                        ? false
                        : null,
                  )
                }
                className={`${fieldClass} mt-1.5 appearance-none`}
              >
                <option value="unknown">{t("common.notSure")}</option>
                <option value="yes">{t("common.yes")}</option>
                <option value="no">{t("common.no")}</option>
              </select>
            </label>
          </div>

          <div>
            <label htmlFor="edit-description" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("edit.description")}
            </label>
            <textarea
              id="edit-description"
              name="description"
              autoComplete="off"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              className={`${fieldClass} mt-2 resize-none leading-5`}
            />
          </div>

          <div>
            <label htmlFor="edit-listing" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("edit.listingUrl")}
            </label>
            <input
              id="edit-listing"
              name="listing-url"
              autoComplete="url"
              value={listingUrl}
              onChange={(event) => setListingUrl(event.target.value)}
              inputMode="url"
              placeholder="https://"
              aria-invalid={errors.listingUrl ? true : undefined}
              aria-describedby={
                errors.listingUrl ? "edit-listing-error" : undefined
              }
              className={`${fieldClass} mt-2`}
            />
            {errorText("listingUrl") && (
              <FieldError id="edit-listing-error" className="mt-1">
                {errorText("listingUrl")}
              </FieldError>
            )}
          </div>

          <div>
            <label htmlFor="edit-notes" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("edit.notes")}
            </label>
            <textarea
              id="edit-notes"
              name="notes"
              autoComplete="off"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              placeholder={t("edit.notesPlaceholder")}
              className={`${fieldClass} mt-2 resize-none leading-5`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-tour-date" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("edit.tourDate")}
              </label>
              <input
                id="edit-tour-date"
                name="tour-date"
                type="date"
                value={tourDate ?? ""}
                onChange={(event) => setTourDate(event.target.value)}
                className={`${fieldClass} mt-2`}
              />
            </div>
            <div>
              <label htmlFor="edit-tour-status" className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("property.tourStatus")}
              </label>
              <select
                id="edit-tour-status"
                name="tour-status"
                value={tourStatus}
                onChange={(event) =>
                  setTourStatus(event.target.value as TourStatus)
                }
                className={`${fieldClass} mt-2 appearance-none`}
              >
                <option value="none">{t("edit.tourNone")}</option>
                <option value="scheduled">{t("edit.tourScheduled")}</option>
                <option value="toured">{t("edit.tourToured")}</option>
                <option value="cancelled">{t("edit.tourCancelled")}</option>
              </select>
            </div>
          </div>
        </div>

        <section className="mt-6 rounded-[22px] border border-line bg-parchment/60 p-4">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
            {t("edit.facts")}
          </p>
          <p className="mt-1 text-[10px] leading-4 text-muted">
            {t("edit.factsHint")}
          </p>

          {featureInputs.length === 0 ? (
            <p className="mt-3 text-[11px] text-muted">{t("edit.unknownHint")}</p>
          ) : (
            <div className="mt-3 space-y-3">
              {featureInputs.map((feature) => {
                const value = factValue(feature.key);
                return (
                  <div key={feature.key}>
                    <p className="text-[10px] text-muted">
                      {translateWishlistText(
                        translateRequirementName(
                          feature.label,
                          locale,
                          feature.key.startsWith("custom:"),
                        ),
                        locale,
                      )}{" "}
                    </p>
                    {feature.kind === "boolean" ? (
                      <select
                        id={`fact-${feature.key}`}
                        name={`fact-${feature.key}`}
                        data-feature-key={feature.key}
                        value={value === true ? "yes" : value === false ? "no" : "unknown"}
                        onChange={(event) =>
                          setFact(
                            feature.key,
                            event.target.value === "yes"
                              ? true
                              : event.target.value === "no"
                                ? false
                                : null,
                          )
                        }
                        className={`${fieldClass} mt-1.5 appearance-none`}
                        aria-label={feature.label}
                      >
                        <option value="unknown">{t("common.notSure")}</option>
                        <option value="yes">{t("common.yes")}</option>
                        <option value="no">{t("common.no")}</option>
                      </select>
                    ) : feature.kind === "number" ? (
                      <FactNumberInput
                        featureKey={feature.key}
                        label={feature.label}
                        value={value}
                        onChange={(next) => setFact(feature.key, next)}
                      />
                    ) : (
                      <input
                        id={`fact-${feature.key}`}
                        name={`fact-${feature.key}`}
                        autoComplete="off"
                        data-feature-key={feature.key}
                        value={value === null || value === undefined ? "" : String(value)}
                        onChange={(event) =>
                          setFact(feature.key, event.target.value || null)
                        }
                        className={`${fieldClass} mt-1.5`}
                        aria-label={feature.label}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-[9.5px] leading-4 text-muted">
            {t("edit.unknownHint")}
          </p>
        </section>

        {confirmSuspicious && (
          <div role="alertdialog" className="mt-5 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3.5">
            <p className="text-[12px] font-medium text-ink">{t("edit.suspiciousTitle")}</p>
            <p className="mt-1 text-[10.5px] leading-4 text-muted">{t("validation.priceWarning")}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmSuspicious(false)}
                className="min-h-10 flex-1 rounded-full border border-line bg-white/70 text-[11px] font-medium text-ink"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => save(true)}
                className="min-h-10 flex-1 rounded-full bg-olive text-[11px] font-medium text-cream"
              >
                {t("edit.saveAnyway")}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={!address.trim() || !validation.valid}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-olive py-3.5 text-[13px] font-medium text-cream transition-colors hover:bg-olive-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 disabled:opacity-50"
        >
          <CheckIcon className="h-4 w-4" />
          {saveResult === "saving"
            ? t("common.saving")
            : saveResult === "shared"
              ? t("edit.savedShared")
              : saveResult === "local"
                ? t("edit.savedLocal")
                : saveResult === "partial"
                  ? t("edit.savedPartial")
                  : saveResult === "account"
                    ? t("edit.savedAccount")
                    : t("edit.save")}
        </button>
        {saveResult === "local" && (
          <p role="alert" className="mt-2 text-center text-[11px] leading-4 text-clay">
            {t("edit.savedLocal")}
          </p>
        )}
        {saveResult === "partial" && (
          <p className="mt-2 text-center text-[10px] leading-4 text-muted">
            {t("edit.savedPartial")}
          </p>
        )}
        {!validation.valid && (
          <FieldError alert className="mt-2 text-center">
            {t("edit.saveError")}
          </FieldError>
        )}
      </form>
    </div>
  );
}
