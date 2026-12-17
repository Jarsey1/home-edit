"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import {
  DEFAULT_BUDGET,
  DEFAULT_COMPARISON_NOTES,
  DEFAULT_HOMES,
  DEFAULT_TOUR_NOTES,
  DEFAULT_WISHLIST,
} from "./defaults";
import { budgetEstimateInfo, type BudgetEstimateInfo } from "./budget-estimate";
import { calculateBudget, inputsForProperty } from "./finance";
import { homePatchToRow, type Home } from "./homes";
import { factsFromHome } from "./property-facts";
import { excludedCityKey, normalizeRegion } from "./locations";
import { isRequirementComplete } from "./requirement-config";
import {
  buildEvaluationRows,
  evaluationId,
  evaluationProgress,
  manualEvaluationMap,
  type EvaluationRow,
} from "./evaluations";
import {
  scoreRequirements,
  type EvaluationState,
  type ScoreResult,
} from "./scoring";
import { hasSupabaseConfig, supabase } from "./supabase";
import {
  decodeMirror,
  encodeMirror,
  mirrorKey,
  QueuedSaver,
  stripInlinePhotos,
  withTimeout,
  type MirrorEnvelope,
} from "./offline-mirror";
import { removePhoto, signedPhotoUrls, uploadPhoto } from "./photo-storage";
import type {
  BudgetSettings,
  ComparisonNote,
  TourNote,
  WishlistItem,
  WishlistKind,
} from "./types";
import {
  DEFAULT_BUDGET_INPUTS,
  DEFAULT_OWNER_ID,
  DEFAULT_WEIGHTS,
  type BudgetInputs,
  type BudgetScenario,
  type FactValue,
  type PropertyDetails,
  type PropertyEvaluation,
  type PropertyFacts,
  type RequirementValue,
  type TourStatus,
  type UserProfile,
  type Wishlist,
  type WishlistCategory,
  type WishlistRequirement,
} from "./v2-types";
import {
  activeWishlist as pickActiveWishlist,
  createRequirement,
  createWishlist,
  newId,
  defaultRequirements,
  duplicateWishlist,
  nowIso,
  requirementsFor,
  requirementsFromLegacy,
  suggestedRequirements,
  upgradeImportedRequirement,
  wishlistSetupProgress,
} from "./wishlists";

type Snapshot = {
  homes: Home[];
  /** Legacy checklist retained for migration and data safety. */
  wishlist: WishlistItem[];
  tourNotes: Record<string, TourNote>;
  budget: BudgetSettings;
  comparisonNotes: ComparisonNote[];
  // V2
  profile: UserProfile;
  wishlists: Wishlist[];
  requirements: WishlistRequirement[];
  details: Record<string, PropertyDetails>;
  scenarios: BudgetScenario[];
  evaluations: PropertyEvaluation[];
};

type SyncStatus = "loading" | "synced" | "local";

export type ScoredHome = {
  home: Home;
  facts: PropertyFacts;
  score: ScoreResult;
  monthlyCost: number | null;
  budgetEstimate: BudgetEstimateInfo;
};

export type EvaluationSummary = {
  home: Home;
  answered: number;
  unanswered: number;
  total: number;
  percent: number;
};

export type NewHomeInput = {
  address: string;
  city: string;
  price: number;
  beds: number;
  baths: number;
  sqft: number;
  lot?: string;
  lotAcres?: number | null;
  garage?: string;
  garageCars?: number | null;
  hoa?: number | null;
  pool?: boolean | null;
  gated?: boolean | null;
  yearBuilt?: number;
  type?: string;
  description?: string;
  features?: string[];
  listingUrl?: string;
  photo?: string | null;
  notes?: string;
  facts?: PropertyFacts;
};

export type HomeUpdate = Partial<
  Pick<
    Home,
    | "address"
    | "city"
    | "price"
    | "beds"
    | "baths"
    | "sqft"
    | "lot"
    | "garage"
    | "pool"
    | "gated"
    | "hoa"
    | "yearBuilt"
    | "type"
    | "description"
    | "features"
    | "saved"
    | "tourRequested"
  >
> & {
  listingUrl?: string;
  photo?: string | null;
  notes?: string;
  favorite?: boolean;
  facts?: PropertyFacts;
  tourDate?: string | null;
  tourStatus?: TourStatus;
};

/**
 * Result of an auth action. `error`/`errorCode` carry the raw Supabase
 * values for mapping through `authErrorKey` (app/lib/auth.ts) — they are
 * never shown to the user directly.
 */
export type AuthResult = {
  ok: boolean;
  error?: string;
  errorCode?: string;
  confirmationRequired?: boolean;
};

type AppData = Snapshot & {
  ready: boolean;
  status: SyncStatus;
  configured: boolean;
  user: User | null;
  authReady: boolean;
  accountReady: boolean;
  accountSynced: boolean;
  /** Load, save or device-mirror degradation (kept for status copy). */
  accountSyncError: boolean;
  authError: boolean;
  retryAuth: () => void;
  /** Account load failed and no device copy exists: retry UI, no app. */
  accountLoadError: boolean;
  /** A save failed; the app stays usable and the save is queued. */
  accountSaveError: boolean;
  /** Showing the device mirror because the account could not load. */
  accountMirror: boolean;
  /** Whether the device mirror copy is actually stored. */
  mirrorSaved: boolean;
  syncRetrying: boolean;
  retryAccountSync: () => void;
  signIn: (
    email: string,
    password: string,
  ) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signUp: (
    email: string,
    password: string,
  ) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  /** Mark onboarding finished so a zero-wishlist account stays in the app. */
  dismissOnboarding: () => void;
  updateDisplayName: (
    name: string,
  ) => Promise<AuthResult>;
  sendPasswordReset: () => Promise<AuthResult>;
  requestPasswordReset: (
    email: string,
  ) => Promise<AuthResult>;
  resendConfirmation: (
    email: string,
  ) => Promise<AuthResult>;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  v2Synced: boolean;
  saving: boolean;
  topMatch: Home;
  savedCount: number;
  upcomingTours: number;
  strongMatches: number;
  wishlistDone: number;
  wishlistTotal: number;
  mustDone: number;
  mustTotal: number;
  activeWishlist: Wishlist | null;
  activeRequirements: WishlistRequirement[];
  wishlistProgress: { configured: number; total: number; percent: number };
  scoredHomes: ScoredHome[];
  topMatches: ScoredHome[];
  homesNeedingEvaluation: ScoredHome[];
  evaluations: PropertyEvaluation[];
  evaluationsSynced: boolean;
  evaluationSummaries: EvaluationSummary[];
  pendingEvaluations: EvaluationSummary[];
  nextEvaluationHome: Home | null;
  defaultScenario: BudgetScenario;
  activeScenario: BudgetScenario;
  getScoreForHome: (homeId: string) => ScoreResult | null;
  getFactsForHome: (homeId: string) => PropertyFacts | null;
  getEvaluationRows: (
    homeId: string,
    wishlistId: string,
    includeUnconfigured?: boolean,
  ) => EvaluationRow[];
  getMonthlyCostForHome: (homeId: string) => number | null;
  getBudgetEstimateForHome: (homeId: string) => BudgetEstimateInfo | null;
  getBudgetScenarioForProperty: (homeId: string) => BudgetScenario | null;
  setEvaluation: (
    homeId: string,
    wishlistId: string,
    requirementId: string,
    state: EvaluationState,
  ) => void;
  addHome: (input: NewHomeInput) => Promise<Home | null>;
  updateHome: (
    homeId: string,
    patch: HomeUpdate,
  ) => Promise<{ home: boolean; details: boolean }>;
  saveHomeFact: (
    homeId: string,
    featureKey: string,
    value: FactValue,
  ) => Promise<{ ok: boolean; shared: boolean }>;
  removeHome: (homeId: string) => void;
  toggleSaved: (homeId: string) => void;
  setTourRequested: (homeId: string, value?: boolean) => void;
  toggleFavorite: (homeId: string) => void;
  toggleWishlistItem: (itemId: string) => void;
  addWishlistItem: (
    kind: WishlistKind,
    label: string,
    category?: string | null,
  ) => void;
  createWishlist: (
    name: string,
    budget?: number | null,
    makeActive?: boolean,
    withSuggestions?: boolean,
  ) => Wishlist | null;
  renameWishlist: (wishlistId: string, name: string) => void;
  duplicateWishlist: (wishlistId: string, name?: string) => Wishlist | null;
  deleteWishlist: (wishlistId: string) => boolean;
  setActiveWishlist: (wishlistId: string) => void;
  updateWishlistBudget: (wishlistId: string, budget: number | null) => void;
  addRequirement: (input: {
    wishlistId: string;
    name: string;
    category: WishlistCategory;
    featureKey: string;
    type: WishlistRequirement["type"];
    expectedValue: RequirementValue;
    importance: WishlistRequirement["importance"];
    weight?: number | null;
    configured?: boolean;
    custom?: boolean;
  }) => WishlistRequirement;
  updateRequirement: (
    requirementId: string,
    patch: Partial<WishlistRequirement>,
  ) => void;
  removeRequirement: (requirementId: string) => void;
  addExcludedCity: (
    wishlistId: string,
    input: { city: string; region: string; country: string },
  ) => { ok: boolean; reason?: "invalid" | "duplicate" | "missing" };
  removeExcludedCity: (wishlistId: string, cityId: string) => void;
  activateRequirements: (
    requirementIds: string[],
  ) => Promise<{ ok: boolean; count: number; error?: string }>;
  bulkSetImportance: (
    requirementIds: string[],
    importance: WishlistRequirement["importance"],
  ) => Promise<{ ok: boolean; error?: string }>;
  bulkRemoveRequirements: (requirementIds: string[]) => Promise<{
    ok: boolean;
    removed: WishlistRequirement[];
    removedEvaluations: PropertyEvaluation[];
    error?: string;
  }>;
  restoreRequirements: (
    requirements: WishlistRequirement[],
    evaluations?: PropertyEvaluation[],
  ) => Promise<boolean>;
  saveTourNote: (
    homeId: string,
    patch: Pick<TourNote, "rating" | "notes" | "pros" | "cons">,
  ) => void;
  updateBudget: (patch: Partial<BudgetSettings>) => void;
  addComparisonNote: (body: string) => void;
  saveScenarioInputs: (
    inputs: BudgetInputs,
    propertyId?: string | null,
    confirmed?: boolean,
  ) => BudgetScenario;
  updateScenarioInputs: (
    scenarioId: string,
    inputs: BudgetInputs,
    confirmed?: boolean,
  ) => void;
};

const STORAGE_KEY = "next-home-edit:data:v3";
const LEGACY_STORAGE_KEY = "next-home-edit:data:v2";

const AppDataContext = createContext<AppData | null>(null);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function downAmountFor(price: number, percent: number) {
  return Math.round(((price * percent) / 100) * 100) / 100;
}

/** Zero HOA can be known (explicitly recorded) or unknown (legacy blank). */
function hoaIsKnown(home: Home) {
  if (
    home.facts &&
    Object.prototype.hasOwnProperty.call(home.facts, "hoa")
  ) {
    return home.facts.hoa !== null && home.facts.hoa !== undefined;
  }
  return home.hoa > 0;
}

function seedV2(
  legacyWishlist: WishlistItem[],
  budget: BudgetSettings,
): Pick<
  Snapshot,
  "profile" | "wishlists" | "requirements" | "details" | "scenarios" | "evaluations"
> {
  const wishlist: Wishlist = {
    id: "wishlist-default",
    name: "Our Next Home",
    isActive: true,
    budget: null,
    excludedCities: [],
    createdAt: "",
    updatedAt: "",
  };
  const requirements =
    legacyWishlist.length > 0
      ? requirementsFromLegacy(wishlist.id, legacyWishlist)
      : defaultRequirements(wishlist.id);

  const scenario: BudgetScenario = {
    id: "scenario-default",
    name: "Baseline plan",
    wishlistId: wishlist.id,
    propertyId: null,
    inputs: {
      ...DEFAULT_BUDGET_INPUTS,
      price: budget.price > 0 ? budget.price : DEFAULT_BUDGET_INPUTS.price,
      downPercent: budget.downPercent,
      downAmount: downAmountFor(budget.price, budget.downPercent),
      rate: budget.rate,
      termYears: budget.term,
    },
    confirmed: false,
    updatedAt: "",
  };

  return {
    profile: {
      id: DEFAULT_OWNER_ID,
      name: "My household",
      preferredLanguage: "en",
      createdAt: "",
    },
    wishlists: [wishlist],
    requirements,
    details: {},
    scenarios: [scenario],
    evaluations: [],
  };
}

function defaultSnapshot(): Snapshot {
  const legacy: Omit<
    Snapshot,
    | "profile"
    | "wishlists"
    | "requirements"
    | "details"
    | "scenarios"
    | "evaluations"
  > = {
    homes: clone(DEFAULT_HOMES),
    wishlist: clone(DEFAULT_WISHLIST),
    tourNotes: clone(DEFAULT_TOUR_NOTES),
    budget: { ...DEFAULT_BUDGET },
    comparisonNotes: clone(DEFAULT_COMPARISON_NOTES),
  };
  return {
    ...legacy,
    ...seedV2(legacy.wishlist, legacy.budget),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeWishlist(value: unknown): Wishlist | null {
  if (!isObject(value) || typeof value.id !== "string") return null;
  const excludedCities = Array.isArray(value.excludedCities)
    ? value.excludedCities
        .filter((city): city is Record<string, unknown> => isObject(city))
        .map((city, index) => {
          const cityName = typeof city.city === "string" ? city.city.trim() : "";
          const region = normalizeRegion(
            typeof city.region === "string" ? city.region : "",
          );
          const country =
            typeof city.country === "string" && city.country.trim()
              ? city.country.trim()
              : "United States";
          const key = excludedCityKey(cityName, region, country);
          if (!cityName || !key) return null;
          return {
            id:
              typeof city.id === "string" && city.id
                ? city.id
                : `city-${index}-${key}`,
            city: cityName,
            region,
            country,
            key,
            createdAt:
              typeof city.createdAt === "string" ? city.createdAt : "",
          };
        })
        .filter((city): city is NonNullable<typeof city> => Boolean(city))
    : [];
  return {
    id: value.id,
    name: typeof value.name === "string" && value.name.trim() ? value.name : "Our Next Home",
    isActive: Boolean(value.isActive),
    budget:
      typeof value.budget === "number" && Number.isFinite(value.budget)
        ? value.budget
        : null,
    excludedCities,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
  };
}

function normalizeRequirement(value: unknown): WishlistRequirement | null {
  if (!isObject(value) || typeof value.id !== "string") return null;
  if (typeof value.wishlistId !== "string" || typeof value.name !== "string") {
    return null;
  }
  const requirement: WishlistRequirement = {
    id: value.id,
    wishlistId: value.wishlistId,
    category: value.category as WishlistCategory,
    name: value.name,
    featureKey: typeof value.featureKey === "string" ? value.featureKey : "custom",
    type: value.type as WishlistRequirement["type"],
    expectedValue: (value.expectedValue ?? null) as RequirementValue,
    importance: value.importance as WishlistRequirement["importance"],
    weight:
      typeof value.weight === "number" && Number.isFinite(value.weight)
        ? value.weight
        : null,
    configured: value.configured !== false,
    position: typeof value.position === "number" ? value.position : 0,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
    custom: Boolean(value.custom),
  };
  return upgradeImportedRequirement(requirement);
}

function normalizeDetails(value: unknown): PropertyDetails | null {
  if (!isObject(value) || typeof value.homeId !== "string") return null;
  return {
    homeId: value.homeId,
    photo: typeof value.photo === "string" && value.photo ? value.photo : null,
    photoPath:
      typeof value.photoPath === "string" && value.photoPath
        ? value.photoPath
        : value.photoPath === null
          ? null
          : undefined,
    listingUrl: typeof value.listingUrl === "string" ? value.listingUrl : "",
    notes: typeof value.notes === "string" ? value.notes : "",
    favorite: Boolean(value.favorite),
    facts: isObject(value.facts) ? (value.facts as PropertyFacts) : {},
    tourDate: typeof value.tourDate === "string" ? value.tourDate : null,
    tourStatus: (typeof value.tourStatus === "string"
      ? value.tourStatus
      : "none") as TourStatus,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
  };
}

function normalizeScenario(value: unknown): BudgetScenario | null {
  if (!isObject(value) || typeof value.id !== "string") return null;
  return {
    id: value.id,
    name: typeof value.name === "string" ? value.name : "",
    wishlistId: typeof value.wishlistId === "string" ? value.wishlistId : null,
    propertyId: typeof value.propertyId === "string" ? value.propertyId : null,
    inputs: { ...DEFAULT_BUDGET_INPUTS, ...(isObject(value.inputs) ? value.inputs : {}) } as BudgetInputs,
    confirmed: value.confirmed === true,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
  };
}

function normalizeEvaluation(value: unknown): PropertyEvaluation | null {
  if (!isObject(value) || typeof value.id !== "string") return null;
  if (
    typeof value.homeId !== "string" ||
    typeof value.wishlistId !== "string" ||
    typeof value.requirementId !== "string"
  ) {
    return null;
  }
  if (value.state !== "met" && value.state !== "not-met") return null;
  return {
    id: value.id,
    homeId: value.homeId,
    wishlistId: value.wishlistId,
    requirementId: value.requirementId,
    state: value.state,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
  };
}

function localSnapshotFromParsed(parsed: Record<string, unknown>): Snapshot {
  const base = defaultSnapshot();
  const legacyWishlist =
    Array.isArray(parsed.wishlist) && parsed.wishlist.length > 0
      ? (parsed.wishlist as WishlistItem[])
      : base.wishlist;
  const budget = isObject(parsed.budget)
    ? { ...base.budget, ...(parsed.budget as Partial<BudgetSettings>) }
    : base.budget;

  const seeded = seedV2(legacyWishlist, budget);
  const wishlistsRaw = Array.isArray(parsed.wishlists)
    ? parsed.wishlists.map(normalizeWishlist).filter((entry): entry is Wishlist => Boolean(entry))
    : [];
  const requirementRaw = Array.isArray(parsed.requirements)
    ? parsed.requirements
        .map(normalizeRequirement)
        .filter((entry): entry is WishlistRequirement => Boolean(entry))
    : [];
  const detailsEntry = isObject(parsed.details)
    ? Object.values(parsed.details)
        .map(normalizeDetails)
        .filter((entry): entry is PropertyDetails => Boolean(entry))
    : [];
  const scenariosRaw = Array.isArray(parsed.scenarios)
    ? parsed.scenarios
        .map(normalizeScenario)
        .filter((entry): entry is BudgetScenario => Boolean(entry))
    : [];
  const evaluationsRaw = Array.isArray(parsed.evaluations)
    ? parsed.evaluations
        .map(normalizeEvaluation)
        .filter((entry): entry is PropertyEvaluation => Boolean(entry))
    : [];

  const wishlists = wishlistsRaw.length > 0 ? wishlistsRaw : seeded.wishlists;
  const activeId = wishlists.find((wishlist) => wishlist.isActive)?.id ?? wishlists[0]?.id;
  const normalizedWishlists = wishlists.map((wishlist) => ({
    ...wishlist,
    isActive: wishlist.id === activeId,
  }));

  return {
    homes: Array.isArray(parsed.homes) ? (parsed.homes as Home[]) : base.homes,
    wishlist: legacyWishlist,
    tourNotes: isObject(parsed.tourNotes)
      ? (parsed.tourNotes as Record<string, TourNote>)
      : base.tourNotes,
    budget,
    comparisonNotes: Array.isArray(parsed.comparisonNotes)
      ? (parsed.comparisonNotes as ComparisonNote[])
      : [],
    profile: isObject(parsed.profile)
      ? {
          ...seeded.profile,
          ...(parsed.profile as Partial<UserProfile>),
        }
      : seeded.profile,
    wishlists: normalizedWishlists,
    requirements: Array.isArray(parsed.requirements)
      ? requirementRaw
      : requirementsFromLegacy(normalizedWishlists[0].id, legacyWishlist),
    details: Object.fromEntries(detailsEntry.map((entry) => [entry.homeId, entry])),
    scenarios: scenariosRaw.length > 0 ? scenariosRaw : seeded.scenarios,
    evaluations: evaluationsRaw,
  };
}

function accountSnapshot(snapshot: Snapshot) {
  // Signed Storage URLs expire and data URLs bloat the snapshot row: when a
  // photo lives in Storage (photoPath set), persist only the path and let
  // the signed-URL refresh restore the display URL on load.
  const stripStoredPhoto = <T extends { photo?: string | null; photoPath?: string | null }>(
    entry: T,
  ): T => (entry.photoPath ? { ...entry, photo: null } : entry);
  return {
    version: 1,
    profile: snapshot.profile,
    wishlists: snapshot.wishlists,
    requirements: snapshot.requirements,
    details: Object.fromEntries(
      Object.entries(snapshot.details).map(([id, detail]) => [
        id,
        stripStoredPhoto(detail),
      ]),
    ),
    scenarios: snapshot.scenarios,
    evaluations: snapshot.evaluations,
    homes: snapshot.homes.map(stripStoredPhoto),
    tourNotes: snapshot.tourNotes,
    comparisonNotes: snapshot.comparisonNotes,
    budget: snapshot.budget,
  };
}

function emptyAccountSnapshot(): Snapshot {
  const base = defaultSnapshot();
  return {
    ...base,
    homes: [],
    wishlist: [],
    wishlists: [],
    requirements: [],
    details: {},
    scenarios: base.scenarios.map((scenario) => ({
      ...scenario,
      wishlistId: null,
      propertyId: null,
      confirmed: false,
    })),
    evaluations: [],
    tourNotes: {},
    comparisonNotes: [],
    budget: { ...DEFAULT_BUDGET },
  };
}

function applyAccountSnapshot(
  current: Snapshot,
  payload: unknown,
): Snapshot {
  if (!isObject(payload)) return current;
  const wishlists = Array.isArray(payload.wishlists)
    ? payload.wishlists
        .map(normalizeWishlist)
        .filter((entry): entry is Wishlist => Boolean(entry))
    : [];
  if (wishlists.length === 0) {
    // An empty snapshot is a real workspace state: the user deleted the last
    // wishlist. Clear it instead of falling back to demo or legacy data.
    const details = isObject(payload.details)
      ? Object.fromEntries(
          Object.values(payload.details)
            .map(normalizeDetails)
            .filter((entry): entry is PropertyDetails => Boolean(entry))
            .map((entry) => [entry.homeId, entry]),
        )
      : {};
    const scenarios = Array.isArray(payload.scenarios)
      ? payload.scenarios
          .map(normalizeScenario)
          .filter((entry): entry is BudgetScenario => Boolean(entry))
      : [];
    const evaluations = Array.isArray(payload.evaluations)
      ? payload.evaluations
          .map(normalizeEvaluation)
          .filter((entry): entry is PropertyEvaluation => Boolean(entry))
      : [];
    return {
      ...current,
      profile: isObject(payload.profile)
        ? { ...current.profile, ...(payload.profile as Partial<UserProfile>) }
        : current.profile,
      tourNotes: isObject(payload.tourNotes)
        ? (payload.tourNotes as Record<string, TourNote>)
        : {},
      comparisonNotes: Array.isArray(payload.comparisonNotes)
        ? (payload.comparisonNotes as ComparisonNote[])
        : [],
      budget: isObject(payload.budget)
        ? { ...current.budget, ...(payload.budget as Partial<BudgetSettings>) }
        : current.budget,
      homes: Array.isArray(payload.homes) ? (payload.homes as Home[]) : [],
      wishlists: [],
      requirements: [],
      details,
      scenarios,
      evaluations,
    };
  }

  const activeId =
    wishlists.find((wishlist) => wishlist.isActive)?.id ?? wishlists[0].id;
  const wishlistIds = new Set(wishlists.map((wishlist) => wishlist.id));
  const requirements = Array.isArray(payload.requirements)
    ? payload.requirements
        .map(normalizeRequirement)
        .filter(
          (entry): entry is WishlistRequirement =>
            entry !== null && wishlistIds.has(entry.wishlistId),
        )
    : current.requirements.filter((requirement) =>
        wishlistIds.has(requirement.wishlistId),
      );
  const details = isObject(payload.details)
    ? Object.fromEntries(
        Object.values(payload.details)
          .map(normalizeDetails)
          .filter((entry): entry is PropertyDetails => Boolean(entry))
          .map((entry) => [entry.homeId, entry]),
      )
    : current.details;
  const scenarios = Array.isArray(payload.scenarios)
    ? payload.scenarios
        .map(normalizeScenario)
        .filter((entry): entry is BudgetScenario => Boolean(entry))
    : current.scenarios;
  const evaluations = Array.isArray(payload.evaluations)
    ? payload.evaluations
        .map(normalizeEvaluation)
        .filter((entry): entry is PropertyEvaluation => Boolean(entry))
    : current.evaluations;

  return {
    ...current,
    profile: isObject(payload.profile)
      ? { ...current.profile, ...(payload.profile as Partial<UserProfile>) }
      : current.profile,
    tourNotes: isObject(payload.tourNotes)
      ? (payload.tourNotes as Record<string, TourNote>)
      : current.tourNotes,
    comparisonNotes: Array.isArray(payload.comparisonNotes)
      ? (payload.comparisonNotes as ComparisonNote[])
      : current.comparisonNotes,
    budget: isObject(payload.budget)
      ? { ...current.budget, ...(payload.budget as Partial<BudgetSettings>) }
      : current.budget,
    // Never fall back to the shared homes table for a signed-in account.
    // Existing snapshots were backfilled before this release; a missing
    // homes field means an empty private workspace.
    homes: Array.isArray(payload.homes) ? (payload.homes as Home[]) : [],
    wishlists: wishlists.map((wishlist) => ({
      ...wishlist,
      isActive: wishlist.id === activeId,
    })),
    requirements,
    details,
    scenarios,
    evaluations,
  };
}

function readStored(): Snapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isObject(parsed)) return null;
    return localSnapshotFromParsed(parsed);
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Database row shapes                                                        */
/* -------------------------------------------------------------------------- */

type HomeRow = {
  id: string;
  address: string;
  city: string;
  price: number | string;
  match: number | string;
  beds: number | string;
  baths: number | string;
  sqft: number | string;
  lot: string;
  garage: string;
  pool: boolean;
  gated: boolean;
  hoa: number | string;
  year_built: number | string;
  type: string;
  days_on_market: number | string;
  image_filter: string;
  description: string;
  features: string[] | null;
  saved: boolean;
  tour_requested: boolean;
  position: number | string;
};

type WishlistRow = {
  id: string;
  kind: WishlistKind;
  category: string | null;
  label: string;
  done: boolean;
  position: number | string;
};

type TourNoteRow = {
  home_id: string;
  rating: number | string;
  notes: string | null;
  pros: string[] | null;
  cons: string[] | null;
  updated_at: string | null;
};

type BudgetRow = {
  id: number | string;
  price: number | string;
  down_percent: number | string;
  term: number | string;
  rate: number | string;
};

type ComparisonRow = {
  id: string;
  body: string;
  created_at: string;
};

type WishlistV2Row = {
  id: string;
  owner_id: string;
  name: string;
  is_active: boolean;
  budget: number | string | null;
  created_at: string | null;
  updated_at: string | null;
};

type RequirementV2Row = {
  id: string;
  wishlist_id: string;
  owner_id: string;
  category: string;
  name: string;
  feature_key: string;
  requirement_type: string;
  expected_value: unknown;
  importance: string;
  weight: number | string | null;
  configured: boolean;
  position: number | string;
  custom: boolean;
  created_at: string | null;
  updated_at: string | null;
};

type DetailsRow = {
  home_id: string;
  owner_id: string;
  photo: string | null;
  listing_url: string;
  notes: string;
  favorite: boolean;
  facts: unknown;
  tour_date: string | null;
  tour_status: string;
  updated_at: string | null;
};

type ScenarioRow = {
  id: string;
  owner_id: string;
  wishlist_id: string | null;
  property_id: string | null;
  name: string;
  inputs: unknown;
  confirmed: boolean | null;
  updated_at: string | null;
};

type EvaluationV2Row = {
  id: string;
  owner_id: string;
  home_id: string;
  wishlist_id: string;
  requirement_id: string;
  state: string;
  created_at: string | null;
  updated_at: string | null;
};

function mapHomeRow(row: HomeRow): Home {
  return {
    id: row.id,
    address: row.address,
    city: row.city,
    price: Number(row.price),
    match: Number(row.match),
    beds: Number(row.beds),
    baths: Number(row.baths),
    sqft: Number(row.sqft),
    lot: row.lot,
    garage: row.garage,
    pool: row.pool,
    gated: row.gated,
    hoa: Number(row.hoa),
    yearBuilt: Number(row.year_built),
    type: row.type,
    daysOnMarket: Number(row.days_on_market),
    imageFilter: row.image_filter,
    description: row.description,
    features: row.features ?? [],
    saved: row.saved,
    tourRequested: row.tour_requested,
  };
}

function toHomeRow(home: Home, position: number) {
  return {
    id: home.id,
    address: home.address,
    city: home.city,
    price: home.price,
    match: home.match,
    beds: home.beds,
    baths: home.baths,
    sqft: home.sqft,
    lot: home.lot,
    garage: home.garage,
    pool: home.pool,
    gated: home.gated,
    hoa: home.hoa,
    year_built: home.yearBuilt,
    type: home.type,
    days_on_market: home.daysOnMarket,
    image_filter: home.imageFilter,
    description: home.description,
    features: home.features,
    saved: home.saved,
    tour_requested: home.tourRequested,
    position,
  };
}

function mapWishlistRow(row: WishlistRow): WishlistItem {
  return {
    id: row.id,
    kind: row.kind,
    category: row.category,
    label: row.label,
    done: row.done,
    position: Number(row.position),
  };
}

function toWishlistRow(item: WishlistItem) {
  return {
    id: item.id,
    kind: item.kind,
    category: item.category,
    label: item.label,
    done: item.done,
    position: item.position,
  };
}

function mapTourNoteRow(row: TourNoteRow): TourNote {
  return {
    homeId: row.home_id,
    rating: Number(row.rating),
    notes: row.notes ?? "",
    pros: row.pros ?? [],
    cons: row.cons ?? [],
    updatedAt: row.updated_at ?? "",
  };
}

function toTourNoteRow(note: TourNote) {
  return {
    home_id: note.homeId,
    rating: note.rating,
    notes: note.notes,
    pros: note.pros,
    cons: note.cons,
    updated_at: note.updatedAt || new Date().toISOString(),
  };
}

function mapBudgetRow(row: BudgetRow): BudgetSettings {
  return {
    price: Number(row.price),
    downPercent: Number(row.down_percent),
    term: Number(row.term),
    rate: Number(row.rate),
  };
}

function toBudgetRow(budget: BudgetSettings) {
  return {
    id: 1,
    price: budget.price,
    down_percent: budget.downPercent,
    term: budget.term,
    rate: budget.rate,
    updated_at: new Date().toISOString(),
  };
}

function mapComparisonRow(row: ComparisonRow): ComparisonNote {
  return { id: row.id, body: row.body, createdAt: row.created_at };
}

function mapWishlistV2Row(row: WishlistV2Row): Wishlist {
  return {
    id: row.id,
    name: row.name,
    isActive: row.is_active,
    budget:
      row.budget === null || row.budget === undefined ? null : Number(row.budget),
    excludedCities: [],
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

function toWishlistV2Row(wishlist: Wishlist, ownerId: string) {
  return {
    id: wishlist.id,
    owner_id: ownerId,
    name: wishlist.name,
    is_active: wishlist.isActive,
    budget: wishlist.budget,
    created_at: wishlist.createdAt || new Date().toISOString(),
    updated_at: wishlist.updatedAt || new Date().toISOString(),
  };
}

function mapRequirementV2Row(row: RequirementV2Row): WishlistRequirement {
  return {
    id: row.id,
    wishlistId: row.wishlist_id,
    category: row.category as WishlistCategory,
    name: row.name,
    featureKey: row.feature_key,
    type: row.requirement_type as WishlistRequirement["type"],
    expectedValue: (row.expected_value ?? null) as RequirementValue,
    importance: row.importance as WishlistRequirement["importance"],
    weight: row.weight === null || row.weight === undefined ? null : Number(row.weight),
    configured: row.configured,
    position: Number(row.position),
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
    custom: row.custom,
  };
}

function toRequirementV2Row(requirement: WishlistRequirement, ownerId: string) {
  return {
    id: requirement.id,
    wishlist_id: requirement.wishlistId,
    owner_id: ownerId,
    category: requirement.category,
    name: requirement.name,
    feature_key: requirement.featureKey,
    requirement_type: requirement.type,
    expected_value: requirement.expectedValue,
    importance: requirement.importance,
    weight: requirement.weight,
    configured: requirement.configured,
    position: requirement.position,
    custom: Boolean(requirement.custom),
    created_at: requirement.createdAt || new Date().toISOString(),
    updated_at: requirement.updatedAt || new Date().toISOString(),
  };
}

function mapDetailsRow(row: DetailsRow): PropertyDetails {
  return {
    homeId: row.home_id,
    photo: row.photo || null,
    listingUrl: row.listing_url ?? "",
    notes: row.notes ?? "",
    favorite: Boolean(row.favorite),
    facts: isObject(row.facts) ? (row.facts as PropertyFacts) : {},
    tourDate: row.tour_date ?? null,
    tourStatus: (row.tour_status ?? "none") as TourStatus,
    updatedAt: row.updated_at ?? "",
  };
}

function toDetailsRow(details: PropertyDetails, ownerId: string) {
  return {
    home_id: details.homeId,
    owner_id: ownerId,
    photo: details.photo,
    listing_url: details.listingUrl,
    notes: details.notes,
    favorite: details.favorite,
    facts: details.facts,
    tour_date: details.tourDate || null,
    tour_status: details.tourStatus,
    updated_at: details.updatedAt || new Date().toISOString(),
  };
}

function mapScenarioRow(row: ScenarioRow): BudgetScenario {
  return {
    id: row.id,
    name: row.name,
    wishlistId: row.wishlist_id,
    propertyId: row.property_id,
    inputs: {
      ...DEFAULT_BUDGET_INPUTS,
      ...(isObject(row.inputs) ? row.inputs : {}),
    } as BudgetInputs,
    confirmed: row.confirmed === true,
    updatedAt: row.updated_at ?? "",
  };
}

function toScenarioRow(scenario: BudgetScenario, ownerId: string) {
  return {
    id: scenario.id,
    owner_id: ownerId,
    wishlist_id: scenario.wishlistId,
    property_id: scenario.propertyId,
    name: scenario.name,
    inputs: scenario.inputs,
    confirmed: scenario.confirmed,
    updated_at: scenario.updatedAt || new Date().toISOString(),
  };
}

function mapEvaluationRow(row: EvaluationV2Row): PropertyEvaluation {
  return {
    id: row.id,
    homeId: row.home_id,
    wishlistId: row.wishlist_id,
    requirementId: row.requirement_id,
    state: row.state === "not-met" ? "not-met" : "met",
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

function toEvaluationRow(evaluation: PropertyEvaluation, ownerId: string) {
  return {
    id: evaluation.id,
    owner_id: ownerId,
    home_id: evaluation.homeId,
    wishlist_id: evaluation.wishlistId,
    requirement_id: evaluation.requirementId,
    state: evaluation.state,
    created_at: evaluation.createdAt || new Date().toISOString(),
    updated_at: evaluation.updatedAt || new Date().toISOString(),
  };
}

function factPatchFor(featureKey: string, value: FactValue) {
  const numeric =
    typeof value === "number" && Number.isFinite(value) ? value : null;

  switch (featureKey) {
    case "price":
      return { price: numeric ?? 0 };
    case "beds":
      return { beds: numeric ?? 0 };
    case "baths":
      return { baths: numeric ?? 0 };
    case "sqft":
      return { sqft: numeric ?? 0 };
    case "yearBuilt":
      return { yearBuilt: numeric ?? 0 };
    case "hoa":
      return { hoa: numeric ?? 0, facts: { hoa: numeric } };
    case "garageCars":
      return {
        garage:
          numeric === null
            ? ""
            : `${numeric} ${numeric === 1 ? "car" : "cars"}`,
        facts: { garageCars: numeric },
      };
    case "pool":
      return { pool: value === true, facts: { pool: value } };
    case "gated":
      return { gated: value === true, facts: { gated: value } };
    case "propertyType":
      return {
        type: typeof value === "string" ? value : "",
        facts: { propertyType: value },
      };
    default:
      return { facts: { [featureKey]: value } };
  }
}

function exclusionRequirement(wishlist: Wishlist): WishlistRequirement | null {
  const cities = wishlist.excludedCities ?? [];
  if (cities.length === 0) return null;
  return {
    id: `excluded-cities-${wishlist.id}`,
    wishlistId: wishlist.id,
    category: "location",
    name: "Cities to avoid",
    featureKey: "excludedCity",
    type: "exclude",
    expectedValue: { values: cities.map((city) => city.key) },
    importance: "dealbreaker",
    weight: null,
    configured: true,
    position: -1,
    createdAt: "",
    updatedAt: "",
    custom: false,
  };
}

function mergeDetails(home: Home, details: PropertyDetails | undefined): Home {
  if (!details) {
    return {
      ...home,
      photo: home.photo ?? null,
      photoPath: home.photoPath ?? null,
      listingUrl: home.listingUrl ?? "",
      notes: home.notes ?? "",
      favorite: home.favorite ?? false,
      facts: home.facts ?? {},
      tourDate: home.tourDate ?? null,
      tourStatus: home.tourStatus ?? "none",
    };
  }
  return {
    ...home,
    photo: details.photo,
    photoPath:
      details.photoPath !== undefined
        ? details.photoPath
        : home.photoPath ?? null,
    listingUrl: details.listingUrl,
    notes: details.notes,
    favorite: details.favorite,
    facts: { ...(home.facts ?? {}), ...details.facts },
    tourDate: details.tourDate,
    tourStatus: details.tourStatus,
  };
}

/* -------------------------------------------------------------------------- */
/* Device mirror (signed-in)                                                  */
/* -------------------------------------------------------------------------- */

type AccountPayload = ReturnType<typeof accountSnapshot>;

const GET_SESSION_TIMEOUT_MS = 10_000;
const ACCOUNT_IO_TIMEOUT_MS = 15_000;

function writeMirror(
  ownerId: string,
  payload: AccountPayload,
  pendingSync: boolean,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      mirrorKey(ownerId),
      encodeMirror(ownerId, payload, pendingSync),
    );
    return true;
  } catch {
    // Quota: inline photo data URLs are the usual culprit. Retry without
    // them; stored photos survive via photoPath.
    try {
      window.localStorage.setItem(
        mirrorKey(ownerId),
        encodeMirror(ownerId, stripInlinePhotos(payload), pendingSync),
      );
      return true;
    } catch {
      return false;
    }
  }
}

function readMirror(
  ownerId: string,
): MirrorEnvelope<AccountPayload> | null {
  if (typeof window === "undefined") return null;
  try {
    return decodeMirror<AccountPayload>(
      window.localStorage.getItem(mirrorKey(ownerId)),
      ownerId,
    );
  } catch {
    return null;
  }
}

function clearMirror(ownerId: string | null) {
  if (!ownerId || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(mirrorKey(ownerId));
  } catch {
    // Storage blocked; nothing else to do.
  }
}

/* -------------------------------------------------------------------------- */
/* Provider                                                                   */
/* -------------------------------------------------------------------------- */

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Snapshot>(defaultSnapshot);
  const [status, setStatus] = useState<SyncStatus>("loading");
  const [v2Synced, setV2Synced] = useState(false);
  const [evaluationsSynced, setEvaluationsSynced] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(0);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!hasSupabaseConfig);
  const [accountReady, setAccountReady] = useState(false);
  const [accountSynced, setAccountSynced] = useState(false);
  const [authError, setAuthError] = useState(false);
  const [authNonce, setAuthNonce] = useState(0);
  const [accountLoadError, setAccountLoadError] = useState(false);
  const [accountSaveError, setAccountSaveError] = useState(false);
  const [accountMirror, setAccountMirror] = useState(false);
  const [mirrorSaved, setMirrorSaved] = useState(false);
  const [syncRetrying, setSyncRetrying] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);
  const accountSyncError =
    accountLoadError || accountSaveError || accountMirror;
  const budgetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataRef = useRef(data);
  const accountReadyFor = useRef<string | null>(null);
  const photoRefreshFor = useRef<string | null>(null);
  const lastAuthUserId = useRef<string | null>(null);
  const saverRef = useRef<{
    userId: string;
    saver: QueuedSaver<AccountPayload>;
  } | null>(null);
  // True while the mirror holds changes the server has not confirmed.
  const mirrorDirtyRef = useRef(false);
  const lastMirrorPayloadRef = useRef<string | null>(null);
  const ownerId = data.profile.id || DEFAULT_OWNER_ID;
  const userId = user?.id ?? null;

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const retryAuth = useCallback(() => {
    setAuthError(false);
    setAuthNonce((nonce) => nonce + 1);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    // A hung getSession must not hang the app on the loading screen:
    // after the timeout we surface a retry banner instead. A late
    // resolution still wins and clears the error.
    void withTimeout(
      supabase.auth.getSession(),
      GET_SESSION_TIMEOUT_MS,
      "getSession",
    )
      .then(({ data: session }) => {
        if (cancelled) return;
        const nextUser = session.session?.user ?? null;
        lastAuthUserId.current = nextUser?.id ?? null;
        setUser(nextUser);
        setAuthError(false);
        setAuthReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn("Session check failed:", error);
        // If onAuthStateChange already delivered a user, a slow
        // getSession is not an error worth banner-ing.
        if (!lastAuthUserId.current) setAuthError(true);
        setAuthReady(true);
      });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (cancelled) return;
        const nextUser = session?.user ?? null;
        if (lastAuthUserId.current !== (nextUser?.id ?? null)) {
          lastAuthUserId.current = nextUser?.id ?? null;
          accountReadyFor.current = null;
          saverRef.current = null;
          mirrorDirtyRef.current = false;
          lastMirrorPayloadRef.current = null;
          setAccountReady(false);
          setAccountSynced(false);
          setAccountLoadError(false);
          setAccountSaveError(false);
          setAccountMirror(false);
          setMirrorSaved(false);
        }
        if (nextUser) setAuthError(false);
        setUser(nextUser);
        setAuthReady(true);
      },
    );
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [authNonce]);

  // Preserve the Supabase error code alongside the message so callers can
  // map it to a translated string (authErrorKey) instead of showing raw
  // English provider text. Thrown failures (e.g. network) are caught the
  // same way.
  const authFailure = useCallback(
    (error: { message: string; code?: string } | unknown): AuthResult => {
      if (error && typeof error === "object" && "message" in error) {
        const { message, code } = error as {
          message: string;
          code?: string;
        };
        return { ok: false, error: message, errorCode: code };
      }
      return { ok: false, error: String(error) };
    },
    [],
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, error: "Account sync is not configured." };
      }
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        return error ? authFailure(error) : { ok: true };
      } catch (error) {
        return authFailure(error);
      }
    },
    [authFailure],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) {
      return { ok: false, error: "Account sync is not configured." };
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          // Pin the return to this exact origin (production vs staging vs
          // preview) instead of the Supabase project's default Site URL.
          redirectTo:
            typeof window === "undefined" ? undefined : window.location.origin,
        },
      });
      return error ? authFailure(error) : { ok: true };
    } catch (error) {
      return authFailure(error);
    }
  }, [authFailure]);

  const signUp = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, error: "Account sync is not configured." };
      }
      try {
        const { data: created, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            // Pin the confirmation link to this exact origin. Without it,
            // Supabase falls back to the project's Site URL, which can send
            // staging/preview signups to production (or vice versa).
            emailRedirectTo:
              typeof window === "undefined"
                ? undefined
                : window.location.origin,
          },
        });
        if (error) return authFailure(error);
        return { ok: true, confirmationRequired: !created.session };
      } catch (error) {
        return authFailure(error);
      }
    },
    [authFailure],
  );

  const updateDisplayName = useCallback(
    async (name: string): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, error: "Account sync is not configured." };
      }
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: "Enter a display name." };
      try {
        const { error } = await supabase.auth.updateUser({
          data: { display_name: trimmed },
        });
        return error ? authFailure(error) : { ok: true };
      } catch (error) {
        return authFailure(error);
      }
    },
    [authFailure],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, error: "Account sync is not configured." };
      }
      const trimmed = email.trim();
      if (!trimmed) {
        return { ok: false, error: "Enter your email address." };
      }
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
          redirectTo:
            typeof window === "undefined"
              ? undefined
              : `${window.location.origin}/reset-password`,
        });
        return error ? authFailure(error) : { ok: true };
      } catch (error) {
        return authFailure(error);
      }
    },
    [authFailure],
  );

  const sendPasswordReset = useCallback(async (): Promise<AuthResult> => {
    if (!user?.email) {
      return { ok: false, error: "No email account is available." };
    }
    return requestPasswordReset(user.email);
  }, [user, requestPasswordReset]);

  const resendConfirmation = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (!supabase) {
        return { ok: false, error: "Account sync is not configured." };
      }
      try {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: email.trim(),
          options: {
            emailRedirectTo:
              typeof window === "undefined"
                ? undefined
                : window.location.origin,
          },
        });
        return error ? authFailure(error) : { ok: true };
      } catch (error) {
        return authFailure(error);
      }
    },
    [authFailure],
  );

  const dismissOnboarding = useCallback(() => {
    setData((current) =>
      current.profile.onboardingDismissed
        ? current
        : {
            ...current,
            profile: { ...current.profile, onboardingDismissed: true },
          },
    );
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!supabase) {
      return { ok: false, error: "Account deletion is not configured." };
    }
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) return { ok: false, error: "Sign in again to delete the account." };
    const response = await fetch("/api/account/delete", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    if (!response.ok) {
      return {
        ok: false,
        error: payload.error ?? "Account deletion could not be completed.",
      };
    }
    clearMirror(lastAuthUserId.current);
    setData(defaultSnapshot());
    await supabase.auth.signOut();
    return { ok: true };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    // The device mirror is private account data: it does not survive
    // sign-out on a shared device.
    clearMirror(lastAuthUserId.current);
    saverRef.current = null;
    mirrorDirtyRef.current = false;
    lastMirrorPayloadRef.current = null;
    await supabase.auth.signOut();
    setAccountReady(false);
    setAccountSynced(false);
    setAccountLoadError(false);
    setAccountSaveError(false);
    setAccountMirror(false);
    setMirrorSaved(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const client = supabase;

    async function load() {
      if (!client) {
        const stored = readStored();
        if (cancelled) return;
        if (stored) setData(stored);
        setStatus("local");
        setReady(true);
        return;
      }

      // Wait until the auth state is known; otherwise the legacy loader can
      // start first and seed demo wishlists for a signed-in account.
      if (!authReady) return;

      // Signed-in accounts read only their private snapshot. Loading the
      // legacy shared tables first can seed demo wishlists and overwrite an
      // empty account before the snapshot wins the race.
      if (userId) {
        if (cancelled) return;
        setStatus("synced");
        setReady(true);
        return;
      }

      try {
        const [
          homesResult,
          wishlistResult,
          notesResult,
          budgetResult,
          comparisonResult,
        ] = await Promise.all([
          client.from("homes").select("*").order("position", { ascending: true }),
          client
            .from("wishlist_items")
            .select("*")
            .order("position", { ascending: true }),
          client.from("tour_notes").select("*"),
          client.from("budget_settings").select("*").eq("id", 1).maybeSingle(),
          client
            .from("comparison_notes")
            .select("*")
            .order("created_at", { ascending: true }),
        ]);

        const failed = [
          homesResult,
          wishlistResult,
          notesResult,
          budgetResult,
          comparisonResult,
        ].find((result) => result.error);
        if (failed?.error) throw failed.error;
        if (cancelled) return;

        const legacy: Snapshot = {
          homes: ((homesResult.data ?? []) as HomeRow[]).map(mapHomeRow),
          wishlist: ((wishlistResult.data ?? []) as WishlistRow[]).map(
            mapWishlistRow,
          ),
          tourNotes: Object.fromEntries(
            ((notesResult.data ?? []) as TourNoteRow[]).map((row) => [
              row.home_id,
              mapTourNoteRow(row),
            ]),
          ),
          budget: budgetResult.data
            ? mapBudgetRow(budgetResult.data as BudgetRow)
            : { ...DEFAULT_BUDGET },
          comparisonNotes: ((comparisonResult.data ?? []) as ComparisonRow[]).map(
            mapComparisonRow,
          ),
          ...seedV2(
            ((wishlistResult.data ?? []) as WishlistRow[]).map(mapWishlistRow),
            budgetResult.data
              ? mapBudgetRow(budgetResult.data as BudgetRow)
              : { ...DEFAULT_BUDGET },
          ),
        };

        // Do not seed shared demo homes, wishlists, notes or budget settings.
        // New accounts start from an empty private snapshot and explicit
        // onboarding. Existing owners keep their own rows through RLS.
        // V2 tables are additive. If the migration has not been run, the app
        // keeps the V2 state on this device instead of failing the whole load.
        let next = legacy;
        let schemaReady = true;
        try {
          const [wishlistsResult, requirementsResult, detailsResult, scenariosResult] =
            await Promise.all([
              client
                .from("wishlists")
                .select("*")
                .eq("owner_id", DEFAULT_OWNER_ID)
                .order("created_at", { ascending: true }),
              client
                .from("wishlist_requirements")
                .select("*")
                .eq("owner_id", DEFAULT_OWNER_ID)
                .order("position", { ascending: true }),
              client
                .from("property_details")
                .select("*")
                .eq("owner_id", DEFAULT_OWNER_ID),
              client
                .from("budget_scenarios")
                .select("*")
                .eq("owner_id", DEFAULT_OWNER_ID)
                .order("updated_at", { ascending: true }),
            ]);

          const v2Error = [
            wishlistsResult,
            requirementsResult,
            detailsResult,
            scenariosResult,
          ].find((result) => result.error);
          if (v2Error?.error) throw v2Error.error;

          const wishlists = ((wishlistsResult.data ?? []) as WishlistV2Row[]).map(
            mapWishlistV2Row,
          );
          const requirements = (
            (requirementsResult.data ?? []) as RequirementV2Row[]
          ).map(mapRequirementV2Row);
          const details = Object.fromEntries(
            ((detailsResult.data ?? []) as DetailsRow[]).map((row) => [
              row.home_id,
              mapDetailsRow(row),
            ]),
          );
          const scenarios = ((scenariosResult.data ?? []) as ScenarioRow[]).map(
            mapScenarioRow,
          );

          if (wishlists.length === 0) {
            const seeded = seedV2(legacy.wishlist, legacy.budget);
            next = {
              ...legacy,
              ...seeded,
            };
            await client.from("profiles").upsert({
              id: DEFAULT_OWNER_ID,
              name: seeded.profile.name,
              preferred_language: seeded.profile.preferredLanguage,
            });
            await client
              .from("wishlists")
              .upsert(
                seeded.wishlists.map((wishlist) =>
                  toWishlistV2Row(wishlist, DEFAULT_OWNER_ID),
                ),
                { onConflict: "id" },
              );
            await client
              .from("wishlist_requirements")
              .upsert(
                seeded.requirements.map((requirement) =>
                  toRequirementV2Row(requirement, DEFAULT_OWNER_ID),
                ),
                { onConflict: "id" },
              );
            await client
              .from("budget_scenarios")
              .upsert(
                seeded.scenarios.map((scenario) =>
                  toScenarioRow(scenario, DEFAULT_OWNER_ID),
                ),
                { onConflict: "id" },
              );
          } else {
            const activeId =
              wishlists.find((wishlist) => wishlist.isActive)?.id ??
              wishlists[0]?.id;
            next = {
              ...legacy,
              wishlists: wishlists.map((wishlist) => ({
                ...wishlist,
                isActive: wishlist.id === activeId,
              })),
              requirements,
              details,
              scenarios:
                scenarios.length > 0
                  ? scenarios
                  : seedV2(legacy.wishlist, legacy.budget).scenarios,
            };
          }
        } catch (error) {
          schemaReady = false;
          const stored = readStored();
          if (stored) {
            next = {
              ...legacy,
              profile: stored.profile,
              wishlists: stored.wishlists,
              requirements: stored.requirements,
              details: stored.details,
              scenarios: stored.scenarios,
            };
          }
          console.warn(
            "V2 tables unavailable — run supabase/migrations/0002_v2.sql to sync wishlists, photos and scenarios.",
            error,
          );
        }

        // Evaluations are additive too. A missing evaluation table must not
        // take down wishlists or property details that already sync.
        let evaluations = next.evaluations ?? [];
        let evaluationsReady = false;
        try {
          const evaluationsResult = await client
            .from("property_evaluations")
            .select("*")
            .eq("owner_id", DEFAULT_OWNER_ID);
          if (evaluationsResult.error) throw evaluationsResult.error;
          evaluations = ((evaluationsResult.data ?? []) as EvaluationV2Row[]).map(
            mapEvaluationRow,
          );
          evaluationsReady = true;
        } catch (error) {
          const stored = readStored();
          if (stored) evaluations = stored.evaluations;
          console.warn(
            "Evaluation table unavailable — run supabase/migrations/0003_evaluations.sql to sync manual evaluations.",
            error,
          );
        }

        if (cancelled) return;
        // Details live in their own V2 table, so merge them into the homes the
        // UI reads. Local snapshots already contain merged homes; merging again
        // is harmless and keeps both paths consistent.
        next = {
          ...next,
          homes: next.homes.map((home) =>
            mergeDetails(home, next.details[home.id]),
          ),
        };
        setV2Synced(schemaReady);
        setEvaluationsSynced(evaluationsReady);
        setData({ ...next, evaluations });
        setStatus("synced");
      } catch (error) {
        if (cancelled) return;
        console.warn(
          "Supabase unavailable — saving to this device instead.",
          error,
        );
        const stored = readStored();
        if (stored) setData(stored);
        setStatus("local");
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [authReady, userId]);

  // Account sync: one private snapshot row per signed-in user. It is loaded
  // after the normal device/shared load so cloud data wins on a new device.
  // A load failure falls back to this user's device mirror (read-only-ish:
  // edits are kept in the mirror and queued, never pushed until a load
  // succeeds, so a transient failure cannot overwrite the server copy).
  // With no mirror, the page shows a load-failure retry screen.
  useEffect(() => {
    if (!supabase) return;
    if (!userId || !ready) return;

    let cancelled = false;
    accountReadyFor.current = null;

    void (async () => {
      try {
        const { data: row, error } = await withTimeout(
          supabase!
            .from("account_snapshots")
            .select("data")
            .eq("owner_id", userId)
            .maybeSingle(),
          ACCOUNT_IO_TIMEOUT_MS,
          "account load",
        );
        if (error) throw error;
        if (cancelled) return;

        if (mirrorDirtyRef.current) {
          // Edits were made against the device mirror while sync was
          // down. The server is reachable again (the select worked), so
          // the queued re-save is an explicit, user-retried last write.
          const payload = accountSnapshot(dataRef.current);
          const { error: pushError } = await withTimeout(
            supabase!.from("account_snapshots").upsert(
              {
                owner_id: userId,
                data: payload,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "owner_id" },
            ),
            ACCOUNT_IO_TIMEOUT_MS,
            "account re-save",
          );
          if (pushError) throw pushError;
          if (cancelled) return;
          mirrorDirtyRef.current = false;
          lastMirrorPayloadRef.current = JSON.stringify(payload);
          setMirrorSaved(writeMirror(userId, payload, false));
        } else if (row?.data) {
          const next = applyAccountSnapshot(dataRef.current, row.data);
          setData(next);
          const payload = accountSnapshot(next);
          lastMirrorPayloadRef.current = JSON.stringify(payload);
          setMirrorSaved(writeMirror(userId, payload, false));
        } else {
          const empty = emptyAccountSnapshot();
          setData(empty);
          const payload = accountSnapshot(empty);
          const { error: seedError } = await withTimeout(
            supabase!.from("account_snapshots").upsert(
              {
                owner_id: userId,
                data: payload,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "owner_id" },
            ),
            ACCOUNT_IO_TIMEOUT_MS,
            "account seed",
          );
          if (seedError) throw seedError;
          if (cancelled) return;
          lastMirrorPayloadRef.current = JSON.stringify(payload);
          setMirrorSaved(writeMirror(userId, payload, false));
        }
        if (cancelled) return;
        accountReadyFor.current = userId;
        setAccountSynced(true);
        setAccountLoadError(false);
        setAccountSaveError(false);
        setAccountMirror(false);
        setAccountReady(true);
      } catch (error) {
        if (cancelled) return;
        console.warn(
          "Account snapshot load unavailable. Run supabase/migrations/0004_account_snapshots.sql.",
          error,
        );
        accountReadyFor.current = null;
        setAccountSynced(false);
        const mirror = readMirror(userId);
        if (mirror) {
          // Show the last known workspace instead of an error screen.
          // accountReadyFor stays null, so autosave cannot push this
          // possibly-stale copy over the server.
          mirrorDirtyRef.current = mirror.pendingSync;
          const applied = applyAccountSnapshot(
            emptyAccountSnapshot(),
            mirror.data,
          );
          // Compare future edits against the normalized applied
          // snapshot, so normalization alone never marks it dirty.
          lastMirrorPayloadRef.current = JSON.stringify(
            accountSnapshot(applied),
          );
          setData(applied);
          setMirrorSaved(true);
          setAccountLoadError(false);
          setAccountMirror(true);
          setAccountReady(true);
        } else {
          setAccountMirror(false);
          setAccountLoadError(true);
          setAccountReady(false);
        }
      } finally {
        if (!cancelled) setSyncRetrying(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, userId, loadNonce]);

  // Signed Storage URLs expire. Refresh them once per signed-in session after
  // the account snapshot (which contains only object paths) has loaded.
  useEffect(() => {
    if (photoRefreshFor.current && photoRefreshFor.current !== userId) {
      photoRefreshFor.current = null;
    }
  }, [userId]);

  useEffect(() => {
    if (!supabase || !userId || !accountReady || accountMirror) return;
    if (photoRefreshFor.current === userId) return;
    const items = data.homes
      .filter(
        (home): home is Home & { photoPath: string } =>
          typeof home.photoPath === "string" && home.photoPath.length > 0,
      )
      .map((home) => ({ homeId: home.id, path: home.photoPath }));
    if (items.length === 0) return;
    photoRefreshFor.current = userId;
    void (async () => {
      try {
        const urls = await signedPhotoUrls(supabase, items);
        if (Object.keys(urls).length === 0) return;
        setData((current) => {
          let changed = false;
          const homes = current.homes.map((home) => {
            const url = urls[home.id];
            if (!url || home.photo === url) return home;
            changed = true;
            return { ...home, photo: url };
          });
          if (!changed) return current;
          const details = { ...current.details };
          for (const [homeId, url] of Object.entries(urls)) {
            const detail = details[homeId];
            if (detail) details[homeId] = { ...detail, photo: url };
          }
          return { ...current, homes, details };
        });
      } catch (error) {
        console.warn("Supabase photo URL refresh failed:", error);
      }
    })();
  }, [accountMirror, accountReady, data.homes, userId]);

  const getSaver = useCallback(
    (ownerId: string): QueuedSaver<AccountPayload> => {
      if (saverRef.current?.userId === ownerId) return saverRef.current.saver;
      const saver = new QueuedSaver<AccountPayload>(
        async (payload) => {
          const { error } = await withTimeout(
            supabase!.from("account_snapshots").upsert(
              {
                owner_id: ownerId,
                data: payload,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "owner_id" },
            ),
            ACCOUNT_IO_TIMEOUT_MS,
            "account save",
          );
          if (error) throw error;
        },
        {
          onSuccess: (payload) => {
            if (lastAuthUserId.current !== ownerId) return;
            setAccountSynced(true);
            setAccountSaveError(false);
            setSyncRetrying(false);
            // Mark the mirror clean only if it still holds exactly the
            // confirmed payload; newer edits stay pending.
            if (
              JSON.stringify(accountSnapshot(dataRef.current)) ===
              JSON.stringify(payload)
            ) {
              lastMirrorPayloadRef.current = JSON.stringify(payload);
              setMirrorSaved(writeMirror(ownerId, payload, false));
            }
          },
          onFailure: (payload, error) => {
            if (lastAuthUserId.current !== ownerId) return;
            console.warn("Account snapshot save failed:", error);
            // A save failure must not replace the app: banner + Retry,
            // with the failed payload kept in the queue and the mirror.
            setAccountSynced(false);
            setAccountSaveError(true);
            setSyncRetrying(false);
            if (
              JSON.stringify(accountSnapshot(dataRef.current)) ===
              JSON.stringify(payload)
            ) {
              setMirrorSaved(writeMirror(ownerId, payload, true));
            }
          },
        },
      );
      saverRef.current = { userId: ownerId, saver };
      return saver;
    },
    [],
  );

  const retryAccountSync = useCallback(() => {
    if (!userId) return;
    setSyncRetrying(true);
    if (accountMirror || accountLoadError) {
      setLoadNonce((nonce) => nonce + 1);
      return;
    }
    const saver = getSaver(userId);
    if (!saver.retry()) {
      saver.enqueue(accountSnapshot(dataRef.current));
    }
  }, [accountLoadError, accountMirror, getSaver, userId]);

  // Reconnecting retries automatically: reload from mirror/load-error,
  // or flush the queued save.
  useEffect(() => {
    if (!accountMirror && !accountLoadError && !accountSaveError) return;
    const onOnline = () => retryAccountSync();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [accountLoadError, accountMirror, accountSaveError, retryAccountSync]);

  // Autosave (debounced) through the queue. Only after a successful load
  // for this user: mirror-mode edits are queued in the mirror instead.
  useEffect(() => {
    if (!supabase || !userId || !ready || !accountReady) return;
    if (accountReadyFor.current !== userId) return;
    const timer = window.setTimeout(() => {
      getSaver(userId).enqueue(accountSnapshot(data));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [accountReady, data, getSaver, ready, userId]);

  // Signed-in device mirror: keep a per-user copy of the snapshot so an
  // offline / failed load can show the workspace and queued edits
  // survive a reload. Keyed by owner; never the legacy shared key.
  useEffect(() => {
    if (!userId || !ready) return;
    if (accountReadyFor.current !== userId && !accountMirror) return;
    const payload = accountSnapshot(data);
    const payloadJson = JSON.stringify(payload);
    // Already mirrored exactly (e.g. just loaded from the server):
    // keep its pending flag instead of re-marking a clean copy pending.
    if (payloadJson === lastMirrorPayloadRef.current) return;
    if (accountMirror && payloadJson !== lastMirrorPayloadRef.current) {
      mirrorDirtyRef.current = true;
    }
    lastMirrorPayloadRef.current = payloadJson;
    const pendingSync = accountMirror
      ? mirrorDirtyRef.current
      : true; // until the queued saver confirms this exact payload
    setMirrorSaved(writeMirror(userId, payload, pendingSync));
  }, [accountMirror, data, ready, userId]);

  // Local mirror keeps device-only mode working across reloads, and protects
  // V2 data when the optional V2 tables have not been created yet.
  useEffect(() => {
    if (!ready) return;
    // Signed-in data uses the per-user mirror above. The legacy shared
    // key can contain stale demo defaults and must not be written or read
    // for a signed-in account.
    if (userId) return;
    if (status !== "local" && v2Synced && evaluationsSynced) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage can be full or blocked; the in-memory state still works.
    }
  }, [data, ready, status, userId, v2Synced, evaluationsSynced]);

  // Keep separate tabs in sync with the local snapshot. Without this, a tab
  // that was opened before the active wishlist changed can keep comparing
  // against the previous wishlist until a full reload.
  useEffect(() => {
    if (!ready) return;
    if (userId) return;
    if (status !== "local" && v2Synced && evaluationsSynced) return;

    const syncFromDevice = () => {
      const stored = readStored();
      if (!stored) return;
      setData((current) => {
        try {
          if (JSON.stringify(current) === JSON.stringify(stored)) {
            return current;
          }
        } catch {
          // Fall through and use the stored snapshot.
        }
        return stored;
      });
    };

    const onStorage = (event: StorageEvent) => {
      if (
        event.key !== STORAGE_KEY &&
        event.key !== LEGACY_STORAGE_KEY
      ) {
        return;
      }
      syncFromDevice();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") syncFromDevice();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready, status, userId, v2Synced, evaluationsSynced]);

  const pushMutation = useCallback(
    (run: () => PromiseLike<{ error: { message: string } | null }>) => {
      if (!hasSupabaseConfig || status !== "synced") return;
      setPendingWrites((count) => count + 1);
      void (async () => {
        try {
          const { error } = await run();
          if (error) {
            console.warn("Supabase write failed:", error.message);
            setStatus("local");
          }
        } catch (error) {
          console.warn("Supabase write failed:", error);
          setStatus("local");
        } finally {
          setPendingWrites((count) => Math.max(0, count - 1));
        }
      })();
    },
    [status],
  );

  const pushV2 = useCallback(
    (run: () => PromiseLike<{ error: { message: string } | null }>) => {
      if (!v2Synced) return;
      pushMutation(run);
    },
    [v2Synced, pushMutation],
  );

  const pushEvaluation = useCallback(
    (run: () => PromiseLike<{ error: { message: string } | null }>) => {
      if (!evaluationsSynced) return;
      pushMutation(run);
    },
    [evaluationsSynced, pushMutation],
  );

  const addHome = useCallback(
    async (input: NewHomeInput): Promise<Home | null> => {
      const address = input.address.trim();
      if (!address) return null;
      const duplicate = data.homes.some(
        (home) => home.address.trim().toLowerCase() === address.toLowerCase(),
      );
      if (duplicate) return null;

      const yearBuilt = Number(input.yearBuilt);
      const facts: PropertyFacts = {
        ...(input.facts ?? {}),
        pool: input.pool ?? null,
        gated: input.gated ?? null,
      };
      if (input.garageCars !== undefined && input.garageCars !== null) {
        facts.garageCars = input.garageCars;
      }
      if (input.hoa !== undefined && input.hoa !== null) {
        facts.hoa = input.hoa;
      }
      if (input.lotAcres !== undefined && input.lotAcres !== null) {
        facts.lotAcres = input.lotAcres;
      }

      const homeId = newId("home");
      let photo = input.photo ?? null;
      let photoPath: string | null = null;
      if (photo && user && supabase) {
        try {
          const uploaded = await uploadPhoto(supabase, user.id, homeId, photo);
          photo = uploaded.url;
          photoPath = uploaded.path;
        } catch (error) {
          // Never lose the photo: keep the compressed data URL as a fallback.
          console.warn("Supabase photo upload failed:", error);
        }
      }

      const home: Home = {
        id: homeId,
        address,
        city: input.city.trim(),
        price: Number.isFinite(input.price) ? Math.max(0, input.price) : 0,
        match: 0,
        beds: Number.isFinite(input.beds) ? Math.max(0, input.beds) : 0,
        baths: Number.isFinite(input.baths) ? Math.max(0, input.baths) : 0,
        sqft: Number.isFinite(input.sqft) ? Math.max(0, input.sqft) : 0,
        lot: input.lot?.trim() ?? "",
        garage: input.garage?.trim() ?? "",
        pool: input.pool === true,
        gated: input.gated === true,
        hoa: input.hoa && input.hoa > 0 ? input.hoa : 0,
        yearBuilt: Number.isFinite(yearBuilt)
          ? Math.max(0, Math.round(yearBuilt))
          : 0,
        type: input.type?.trim() || "Single family",
        daysOnMarket: 0,
        imageFilter: "none",
        description: input.description?.trim() ?? "",
        features: input.features ?? [],
        saved: true,
        tourRequested: false,
        photo,
        photoPath,
        listingUrl: input.listingUrl?.trim() ?? "",
        notes: input.notes?.trim() ?? "",
        favorite: false,
        facts,
        tourDate: null,
        tourStatus: "none",
      };

      const details: PropertyDetails = {
        homeId: home.id,
        photo: home.photo ?? null,
        photoPath,
        listingUrl: home.listingUrl ?? "",
        notes: home.notes ?? "",
        favorite: false,
        facts,
        tourDate: null,
        tourStatus: "none",
        updatedAt: nowIso(),
      };

      setData((current) => ({
        ...current,
        homes: [...current.homes, home],
        details: { ...current.details, [home.id]: details },
      }));
      if (!user) {
        pushMutation(() =>
          supabase!
            .from("homes")
            .insert(toHomeRow(home, data.homes.length)),
        );
        // Facts (including "unknown" pool/gated choices) live in the V2 details
        // record. pushV2 is a no-op until the migration has been run.
        pushV2(() =>
          supabase!
            .from("property_details")
            .upsert(toDetailsRow(details, ownerId), { onConflict: "home_id" }),
        );
      }

      return home;
    },
    [data.homes, ownerId, pushMutation, pushV2, user],
  );

  const updateHome = useCallback(
    async (
      homeId: string,
      patch: HomeUpdate,
    ): Promise<{ home: boolean; details: boolean }> => {
      const coreKeys: (keyof Home)[] = [
        "address",
        "city",
        "price",
        "beds",
        "baths",
        "sqft",
        "lot",
        "garage",
        "pool",
        "gated",
        "hoa",
        "yearBuilt",
        "type",
        "description",
        "features",
        "saved",
        "tourRequested",
      ];
      const corePatch: Record<string, unknown> = {};
      for (const key of coreKeys) {
        if (key in patch) corePatch[key] = patch[key as keyof HomeUpdate];
      }

      const currentHome = data.homes.find((home) => home.id === homeId);
      const existingDetails = data.details[homeId];

      // Photos live in private Storage when the account is signed in. Keep the
      // data URL only as an offline/local fallback.
      let resolvedPhoto = patch.photo;
      let resolvedPhotoPath: string | null | undefined;
      if (patch.photo !== undefined && user && supabase) {
        if (patch.photo === null) {
          resolvedPhoto = null;
          resolvedPhotoPath = null;
          if (existingDetails?.photoPath) {
            try {
              await removePhoto(supabase, existingDetails.photoPath);
            } catch (error) {
              console.warn("Supabase photo removal failed:", error);
            }
          }
        } else if (patch.photo.startsWith("data:")) {
          try {
            const uploaded = await uploadPhoto(
              supabase,
              user.id,
              homeId,
              patch.photo,
            );
            resolvedPhoto = uploaded.url;
            resolvedPhotoPath = uploaded.path;
          } catch (error) {
            console.warn("Supabase photo upload failed:", error);
            resolvedPhotoPath = null;
          }
        } else {
          // An unchanged signed or external URL keeps its existing path.
          resolvedPhotoPath =
            existingDetails?.photoPath ?? currentHome?.photoPath ?? null;
        }
      }

      const detailPatch = {
        listingUrl: patch.listingUrl,
        photo: resolvedPhoto,
        notes: patch.notes,
        favorite: patch.favorite,
        facts: patch.facts,
        tourDate: patch.tourDate,
        tourStatus: patch.tourStatus,
      };
      const hasDetailPatch = Object.values(detailPatch).some(
        (value) => value !== undefined,
      );

      const nextHome = currentHome
        ? ({ ...currentHome, ...corePatch } as Home)
        : null;
      let nextDetails: PropertyDetails | null = null;
      if (hasDetailPatch) {
        const baseDetails: PropertyDetails = existingDetails ?? {
          homeId,
          photo: null,
          photoPath: null,
          listingUrl: "",
          notes: "",
          favorite: false,
          facts: {},
          tourDate: null,
          tourStatus: "none",
          updatedAt: "",
        };
        nextDetails = {
          ...baseDetails,
          ...(detailPatch.listingUrl !== undefined
            ? { listingUrl: detailPatch.listingUrl }
            : {}),
          ...(detailPatch.photo !== undefined ? { photo: detailPatch.photo } : {}),
          ...(resolvedPhotoPath !== undefined
            ? { photoPath: resolvedPhotoPath }
            : {}),
          ...(detailPatch.notes !== undefined ? { notes: detailPatch.notes } : {}),
          ...(detailPatch.favorite !== undefined
            ? { favorite: detailPatch.favorite }
            : {}),
          ...(detailPatch.facts !== undefined
            ? { facts: { ...baseDetails.facts, ...detailPatch.facts } }
            : {}),
          ...(detailPatch.tourDate !== undefined
            ? { tourDate: detailPatch.tourDate }
            : {}),
          ...(detailPatch.tourStatus !== undefined
            ? { tourStatus: detailPatch.tourStatus }
            : {}),
          updatedAt: nowIso(),
        };
      }

      setData((current) => {
        const homes = current.homes.map((home) => {
          if (home.id !== homeId) return home;
          const merged = { ...home, ...corePatch } as Home;
          return nextDetails ? mergeDetails(merged, nextDetails) : merged;
        });

        return {
          ...current,
          homes,
          details: nextDetails
            ? { ...current.details, [homeId]: nextDetails }
            : current.details,
        };
      });

      let homeSynced = false;
      let detailsSynced = false;

      if (hasSupabaseConfig && !user) {
        // Attempt the cloud write even if the last read fell back to local.
        // A transient outage should not force every future edit to stay on
        // this device forever. Failures are reported to the caller.
        // The listing write and the optional V2 details write are independent.
        // A missing V2 table must not make a successful price/bedroom update
        // look like it failed.
        try {
          if (Object.keys(corePatch).length > 0) {
            const updateResult = await supabase!
              .from("homes")
              .update(homePatchToRow(corePatch))
              .eq("id", homeId)
              .select("id");
            if (updateResult.error) throw updateResult.error;
            if (updateResult.data && updateResult.data.length > 0) {
              homeSynced = true;
            } else if (nextHome && homeId.startsWith("home-")) {
              // A locally-created home can be edited before its original insert
              // completes. Upsert it so the edit reaches the shared dataset.
              const position = data.homes.findIndex((home) => home.id === homeId);
              const upsertResult = await supabase!
                .from("homes")
                .upsert(toHomeRow(nextHome, Math.max(0, position)), {
                  onConflict: "id",
                });
              if (upsertResult.error) throw upsertResult.error;
              homeSynced = true;
            } else {
              // The row is not in the shared dataset. Do not silently claim a
              // successful cloud save; the caller shows a device-only result.
              homeSynced = false;
            }
          } else {
            homeSynced = true;
          }
        } catch (error) {
          console.warn("Supabase home write failed:", error);
          setStatus("local");
          homeSynced = false;
        }

        if (!nextDetails) {
          detailsSynced = true;
        } else if (v2Synced) {
          try {
            const detailsResult = await supabase!
              .from("property_details")
              .upsert(toDetailsRow(nextDetails, ownerId), {
                onConflict: "home_id",
              });
            if (detailsResult.error) throw detailsResult.error;
            detailsSynced = true;
          } catch (error) {
            console.warn("Supabase property details write failed:", error);
            detailsSynced = false;
          }
        }
      }

      return { home: homeSynced, details: detailsSynced };
    },
    [data.details, data.homes, ownerId, v2Synced, user],
  );

  const saveHomeFact = useCallback(
    async (
      homeId: string,
      featureKey: string,
      value: FactValue,
    ): Promise<{ ok: boolean; shared: boolean }> => {
      const home = data.homes.find((entry) => entry.id === homeId);
      if (!home) return { ok: false, shared: false };
      const result = await updateHome(
        homeId,
        factPatchFor(featureKey, value) as HomeUpdate,
      );
      // The local update always succeeds; `shared` only reports the cloud
      // portion so the confirmation never overstates synchronization.
      return { ok: true, shared: result.home && result.details };
    },
    [data.homes, updateHome],
  );

  const removeHome = useCallback(
    (homeId: string) => {
      const home = data.homes.find((entry) => entry.id === homeId);
      if (!home) return;

      if (user && supabase && home.photoPath) {
        void removePhoto(supabase, home.photoPath).catch((error) =>
          console.warn("Supabase photo removal failed:", error),
        );
      }

      setData((current) => {
        const tourNotes = { ...current.tourNotes };
        delete tourNotes[homeId];
        const details = { ...current.details };
        delete details[homeId];
        return {
          ...current,
          homes: current.homes.filter((entry) => entry.id !== homeId),
          tourNotes,
          details,
          evaluations: current.evaluations.filter(
            (evaluation) => evaluation.homeId !== homeId,
          ),
          scenarios: current.scenarios.filter(
            (scenario) => scenario.propertyId !== homeId,
          ),
        };
      });

      // Property details and scenario FKs cascade from the home row.
      if (!user) {
        pushMutation(() => supabase!.from("homes").delete().eq("id", homeId));
      }
    },
    [data.homes, pushMutation, user],
  );

  const toggleSaved = useCallback(
    (homeId: string) => {
      const home = data.homes.find((entry) => entry.id === homeId);
      if (!home) return;
      void updateHome(homeId, { saved: !home.saved });
    },
    [data.homes, updateHome],
  );

  const setTourRequested = useCallback(
    (homeId: string, value?: boolean) => {
      const home = data.homes.find((entry) => entry.id === homeId);
      if (!home) return;
      const tourRequested = value ?? !home.tourRequested;
      void updateHome(homeId, { tourRequested });
    },
    [data.homes, updateHome],
  );

  const toggleFavorite = useCallback(
    (homeId: string) => {
      const home = data.homes.find((entry) => entry.id === homeId);
      if (!home) return;
      void updateHome(homeId, { favorite: !home.favorite });
    },
    [data.homes, updateHome],
  );

  const toggleWishlistItem = useCallback(
    (itemId: string) => {
      const item = data.wishlist.find((entry) => entry.id === itemId);
      if (!item) return;
      const done = !item.done;
      setData((current) => ({
        ...current,
        wishlist: current.wishlist.map((entry) =>
          entry.id === itemId ? { ...entry, done } : entry,
        ),
      }));
      pushMutation(() =>
        supabase!.from("wishlist_items").update({ done }).eq("id", itemId),
      );
    },
    [data.wishlist, pushMutation],
  );

  const addWishlistItem = useCallback(
    (kind: WishlistKind, label: string, category: string | null = null) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      const position =
        data.wishlist
          .filter(
            (item) =>
              item.kind === kind && (item.category ?? null) === category,
          )
          .reduce((max, item) => Math.max(max, item.position), -1) + 1;
      const item: WishlistItem = {
        id: newId("wishlist-item"),
        kind,
        category,
        label: trimmed,
        done: false,
        position,
      };
      setData((current) => ({
        ...current,
        wishlist: [...current.wishlist, item],
      }));
      pushMutation(() =>
        supabase!.from("wishlist_items").insert(toWishlistRow(item)),
      );
    },
    [data.wishlist, pushMutation],
  );

  const createWishlistAction = useCallback(
    (
      name: string,
      budget: number | null = null,
      makeActive = false,
      withSuggestions = true,
    ) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const active = makeActive || data.wishlists.length === 0;
      const wishlist = createWishlist(trimmed, {
        active,
        budget,
      });
      const suggestions = withSuggestions
        ? suggestedRequirements(wishlist.id)
        : [];
      const deactivated = active
        ? data.wishlists
            .filter((entry) => entry.isActive)
            .map((entry) => ({ ...entry, isActive: false }))
        : [];
      setData((current) => ({
        ...current,
        profile: { ...current.profile, onboardingDismissed: true },
        wishlists: [
          ...current.wishlists.map((entry) =>
            active ? { ...entry, isActive: false } : entry,
          ),
          wishlist,
        ],
        requirements: [...current.requirements, ...suggestions],
      }));
      pushV2(() =>
        supabase!
          .from("wishlists")
          .upsert(toWishlistV2Row(wishlist, ownerId), { onConflict: "id" }),
      );
      if (suggestions.length > 0) {
        pushV2(() =>
          supabase!
            .from("wishlist_requirements")
            .upsert(
              suggestions.map((requirement) =>
                toRequirementV2Row(requirement, ownerId),
              ),
              { onConflict: "id" },
            ),
        );
      }
      if (deactivated.length > 0) {
        pushV2(() =>
          supabase!
            .from("wishlists")
            .upsert(
              deactivated.map((entry) => toWishlistV2Row(entry, ownerId)),
              { onConflict: "id" },
            ),
        );
      }
      return wishlist;
    },
    [data.wishlists, ownerId, pushV2],
  );

  const renameWishlist = useCallback(
    (wishlistId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const existing = data.wishlists.find(
        (wishlist) => wishlist.id === wishlistId,
      );
      if (!existing) return;
      const updated: Wishlist = {
        ...existing,
        name: trimmed,
        updatedAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        wishlists: current.wishlists.map((wishlist) =>
          wishlist.id === wishlistId ? updated : wishlist,
        ),
      }));
      pushV2(() =>
        supabase!
          .from("wishlists")
          .upsert(toWishlistV2Row(updated, ownerId), { onConflict: "id" }),
      );
    },
    [data.wishlists, ownerId, pushV2],
  );

  const duplicateWishlistAction = useCallback(
    (wishlistId: string, name?: string) => {
      const source = data.wishlists.find((wishlist) => wishlist.id === wishlistId);
      if (!source) return null;
      const copy = duplicateWishlist(
        source,
        data.requirements,
        name?.trim() || `${source.name} copy`,
      );
      setData((current) => ({
        ...current,
        wishlists: [...current.wishlists, copy.wishlist],
        requirements: [...current.requirements, ...copy.requirements],
      }));
      pushV2(() =>
        supabase!
          .from("wishlists")
          .upsert(toWishlistV2Row(copy.wishlist, ownerId), { onConflict: "id" }),
      );
      if (copy.requirements.length > 0) {
        pushV2(() =>
          supabase!
            .from("wishlist_requirements")
            .upsert(
              copy.requirements.map((requirement) =>
                toRequirementV2Row(requirement, ownerId),
              ),
              { onConflict: "id" },
            ),
        );
      }
      return copy.wishlist;
    },
    [data.requirements, data.wishlists, ownerId, pushV2],
  );

  const deleteWishlist = useCallback(
    (wishlistId: string) => {
      // Deleting the last wishlist is the explicit "start fresh" path.
      if (data.wishlists.length === 1) {
        for (const home of data.homes) {
          if (user && supabase && home.photoPath) {
            void removePhoto(supabase, home.photoPath).catch((error) =>
              console.warn("Supabase photo removal failed:", error),
            );
          }
        }
        setData((current) => ({
          ...emptyAccountSnapshot(),
          // Stay in the app with zero wishlists; do not trap the user back
          // on onboarding after an explicit start-fresh delete.
          profile: { ...current.profile, onboardingDismissed: true },
        }));
        pushV2(() => supabase!.from("wishlists").delete().eq("id", wishlistId));
        return true;
      }

      const remaining = data.wishlists.filter(
        (wishlist) => wishlist.id !== wishlistId,
      );
      const wasActive = data.wishlists.find(
        (wishlist) => wishlist.id === wishlistId,
      )?.isActive;
      const nextActiveId = wasActive ? remaining[0]?.id : undefined;
      setData((current) => ({
        ...current,
        wishlists: remaining.map((wishlist) => ({
          ...wishlist,
          isActive: nextActiveId ? wishlist.id === nextActiveId : wishlist.isActive,
        })),
        requirements: current.requirements.filter(
          (requirement) => requirement.wishlistId !== wishlistId,
        ),
        evaluations: current.evaluations.filter(
          (evaluation) => evaluation.wishlistId !== wishlistId,
        ),
        scenarios: current.scenarios.map((scenario) =>
          scenario.wishlistId === wishlistId
            ? { ...scenario, wishlistId: null }
            : scenario,
        ),
      }));
      pushV2(() => supabase!.from("wishlists").delete().eq("id", wishlistId));
      if (nextActiveId) {
        pushV2(() =>
          supabase!
            .from("wishlists")
            .update({ is_active: true })
            .eq("id", nextActiveId),
        );
      }
      return true;
    },
    [data.homes, data.wishlists, pushV2, user],
  );

  const setActiveWishlist = useCallback(
    (wishlistId: string) => {
      if (!data.wishlists.some((wishlist) => wishlist.id === wishlistId)) return;
      const changed = data.wishlists
        .filter((wishlist) => wishlist.isActive !== (wishlist.id === wishlistId))
        .map((wishlist) => ({
          ...wishlist,
          isActive: wishlist.id === wishlistId,
        }));
      setData((current) => ({
        ...current,
        wishlists: current.wishlists.map((wishlist) => ({
          ...wishlist,
          isActive: wishlist.id === wishlistId,
        })),
      }));
      if (changed.length > 0) {
        pushV2(() =>
          supabase!
            .from("wishlists")
            .upsert(
              changed.map((wishlist) => toWishlistV2Row(wishlist, ownerId)),
              { onConflict: "id" },
            ),
        );
      }
    },
    [data.wishlists, ownerId, pushV2],
  );

  const updateWishlistBudget = useCallback(
    (wishlistId: string, budget: number | null) => {
      const value =
        budget !== null && Number.isFinite(budget) && budget > 0 ? budget : null;
      const existing = data.wishlists.find(
        (wishlist) => wishlist.id === wishlistId,
      );
      if (!existing) return;
      const updated: Wishlist = {
        ...existing,
        budget: value,
        updatedAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        wishlists: current.wishlists.map((wishlist) =>
          wishlist.id === wishlistId ? updated : wishlist,
        ),
      }));
      pushV2(() =>
        supabase!
          .from("wishlists")
          .upsert(toWishlistV2Row(updated, ownerId), { onConflict: "id" }),
      );
    },
    [data.wishlists, ownerId, pushV2],
  );

  const addRequirement = useCallback(
    (input: Parameters<typeof createRequirement>[0]) => {
      const position =
        data.requirements
          .filter((requirement) => requirement.wishlistId === input.wishlistId)
          .reduce((max, requirement) => Math.max(max, requirement.position), -1) +
        1;
      const requirement = createRequirement({
        ...input,
        position,
        configured: input.configured ?? true,
      });
      setData((current) => ({
        ...current,
        requirements: [...current.requirements, requirement],
      }));
      pushV2(() =>
        supabase!
          .from("wishlist_requirements")
          .upsert(toRequirementV2Row(requirement, ownerId), {
            onConflict: "id",
          }),
      );
      return requirement;
    },
    [data.requirements, ownerId, pushV2],
  );

  const updateRequirement = useCallback(
    (requirementId: string, patch: Partial<WishlistRequirement>) => {
      const existing = data.requirements.find(
        (requirement) => requirement.id === requirementId,
      );
      if (!existing) return;
      const updated: WishlistRequirement = {
        ...existing,
        ...patch,
        updatedAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        requirements: current.requirements.map((requirement) =>
          requirement.id === requirementId ? updated : requirement,
        ),
      }));
      pushV2(() =>
        supabase!
          .from("wishlist_requirements")
          .upsert(toRequirementV2Row(updated, ownerId), { onConflict: "id" }),
      );
    },
    [data.requirements, ownerId, pushV2],
  );

  const removeRequirement = useCallback(
    (requirementId: string) => {
      setData((current) => ({
        ...current,
        requirements: current.requirements.filter(
          (requirement) => requirement.id !== requirementId,
        ),
        evaluations: current.evaluations.filter(
          (evaluation) => evaluation.requirementId !== requirementId,
        ),
      }));
      pushV2(() =>
        supabase!.from("wishlist_requirements").delete().eq("id", requirementId),
      );
    },
    [pushV2],
  );

  const setEvaluation = useCallback(
    (
      homeId: string,
      wishlistId: string,
      requirementId: string,
      state: EvaluationState,
    ) => {
      const id = evaluationId(homeId, wishlistId, requirementId);
      if (state === "unknown") {
        setData((current) => ({
          ...current,
          evaluations: current.evaluations.filter((entry) => entry.id !== id),
        }));
        pushEvaluation(() =>
          supabase!.from("property_evaluations").delete().eq("id", id),
        );
        return;
      }

      const existing = data.evaluations.find((entry) => entry.id === id);
      const timestamp = nowIso();
      const evaluation: PropertyEvaluation = {
        id,
        homeId,
        wishlistId,
        requirementId,
        state,
        createdAt: existing?.createdAt || timestamp,
        updatedAt: timestamp,
      };
      setData((current) => ({
        ...current,
        evaluations: [
          ...current.evaluations.filter((entry) => entry.id !== id),
          evaluation,
        ],
      }));
      pushEvaluation(() =>
        supabase!
          .from("property_evaluations")
          .upsert(toEvaluationRow(evaluation, ownerId), { onConflict: "id" }),
      );
    },
    [data.evaluations, ownerId, pushEvaluation],
  );

  const addExcludedCity = useCallback(
    (
      wishlistId: string,
      input: { city: string; region: string; country: string },
    ): { ok: boolean; reason?: "invalid" | "duplicate" | "missing" } => {
      const wishlist = data.wishlists.find((entry) => entry.id === wishlistId);
      if (!wishlist) return { ok: false, reason: "missing" };
      const city = input.city.trim();
      const region = normalizeRegion(input.region);
      const country = input.country.trim() || "United States";
      const key = excludedCityKey(city, region, country);
      if (!city || !region || !key) return { ok: false, reason: "invalid" };
      if (
        (wishlist.excludedCities ?? []).some((entry) => entry.key === key)
      ) {
        return { ok: false, reason: "duplicate" };
      }
      const timestamp = nowIso();
      const updated: Wishlist = {
        ...wishlist,
        excludedCities: [
          ...(wishlist.excludedCities ?? []),
          {
            id: newId("city"),
            city,
            region,
            country,
            key,
            createdAt: timestamp,
          },
        ],
        updatedAt: timestamp,
      };
      setData((current) => ({
        ...current,
        wishlists: current.wishlists.map((entry) =>
          entry.id === wishlistId ? updated : entry,
        ),
      }));
      return { ok: true };
    },
    [data.wishlists],
  );

  const removeExcludedCity = useCallback(
    (wishlistId: string, cityId: string) => {
      const wishlist = data.wishlists.find((entry) => entry.id === wishlistId);
      if (!wishlist) return;
      const updated: Wishlist = {
        ...wishlist,
        excludedCities: (wishlist.excludedCities ?? []).filter(
          (entry) => entry.id !== cityId,
        ),
        updatedAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        wishlists: current.wishlists.map((entry) =>
          entry.id === wishlistId ? updated : entry,
        ),
      }));
    },
    [data.wishlists],
  );

  const activateRequirements = useCallback(
    async (
      requirementIds: string[],
    ): Promise<{ ok: boolean; count: number; error?: string }> => {
      const active = pickActiveWishlist(data.wishlists);
      const targets = data.requirements.filter(
        (requirement) =>
          requirementIds.includes(requirement.id) &&
          requirement.wishlistId === active?.id &&
          requirement.configured === false &&
          requirement.importance !== "ignore" &&
          isRequirementComplete(requirement),
      );
      if (targets.length === 0) {
        return { ok: true, count: 0 };
      }

      const previous = new Map(
        targets.map((requirement) => [requirement.id, requirement]),
      );
      const timestamp = nowIso();

      setData((current) => ({
        ...current,
        requirements: current.requirements.map((requirement) =>
          previous.has(requirement.id)
            ? { ...requirement, configured: true, updatedAt: timestamp }
            : requirement,
        ),
      }));

      if (v2Synced) {
        const { error } = await supabase!
          .from("wishlist_requirements")
          .update({ configured: true, updated_at: timestamp })
          .in(
            "id",
            targets.map((requirement) => requirement.id),
          );
        if (error) {
          setData((current) => ({
            ...current,
            requirements: current.requirements.map((requirement) =>
              previous.get(requirement.id) ?? requirement,
            ),
          }));
          return { ok: false, count: 0, error: error.message };
        }
      }

      return { ok: true, count: targets.length };
    },
    [data.requirements, data.wishlists, v2Synced],
  );

  const bulkSetImportance = useCallback(
    async (
      requirementIds: string[],
      importance: WishlistRequirement["importance"],
    ): Promise<{ ok: boolean; error?: string }> => {
      if (requirementIds.length === 0) {
        return { ok: false, error: "No requirements selected" };
      }
      const active = pickActiveWishlist(data.wishlists);
      const targets = data.requirements.filter(
        (requirement) =>
          requirementIds.includes(requirement.id) &&
          requirement.wishlistId === active?.id,
      );
      if (targets.length === 0) {
        return { ok: false, error: "No requirements selected" };
      }
      const previous = new Map(
        targets.map((requirement) => [requirement.id, requirement]),
      );
      const timestamp = nowIso();
      const completeIds = targets
        .filter((requirement) => isRequirementComplete(requirement))
        .map((requirement) => requirement.id);

      setData((current) => ({
        ...current,
        requirements: current.requirements.map((requirement) =>
          previous.has(requirement.id)
            ? {
                ...requirement,
                importance,
                configured:
                  completeIds.includes(requirement.id) ||
                  requirement.configured,
                updatedAt: timestamp,
              }
            : requirement,
        ),
      }));

      if (v2Synced) {
        const { error } = await supabase!
          .from("wishlist_requirements")
          .update({ importance, updated_at: timestamp })
          .in(
            "id",
            targets.map((requirement) => requirement.id),
          );
        if (error) {
          setData((current) => ({
            ...current,
            requirements: current.requirements.map((requirement) =>
              previous.get(requirement.id) ?? requirement,
            ),
          }));
          return { ok: false, error: error.message };
        }
        if (completeIds.length > 0) {
          const activation = await supabase!
            .from("wishlist_requirements")
            .update({ configured: true, updated_at: timestamp })
            .in("id", completeIds);
          if (activation.error) {
            setData((current) => ({
              ...current,
              requirements: current.requirements.map((requirement) =>
                previous.get(requirement.id) ?? requirement,
              ),
            }));
            return { ok: false, error: activation.error.message };
          }
        }
      }

      return { ok: true };
    },
    [data.requirements, data.wishlists, v2Synced],
  );

  const bulkRemoveRequirements = useCallback(
    async (
      requirementIds: string[],
    ): Promise<{
      ok: boolean;
      removed: WishlistRequirement[];
      removedEvaluations: PropertyEvaluation[];
      error?: string;
    }> => {
      const active = pickActiveWishlist(data.wishlists);
      const removed = data.requirements.filter(
        (requirement) =>
          requirementIds.includes(requirement.id) &&
          requirement.wishlistId === active?.id,
      );
      const removedEvaluations = data.evaluations.filter((evaluation) =>
        requirementIds.includes(evaluation.requirementId),
      );
      if (removed.length === 0) {
        return { ok: false, removed: [], removedEvaluations: [] };
      }

      setData((current) => ({
        ...current,
        requirements: current.requirements.filter(
          (requirement) => !requirementIds.includes(requirement.id),
        ),
        evaluations: current.evaluations.filter(
          (evaluation) =>
            !requirementIds.includes(evaluation.requirementId),
        ),
      }));

      if (v2Synced) {
        const { error } = await supabase!
          .from("wishlist_requirements")
          .delete()
          .in("id", requirementIds);
        if (error) {
          setData((current) => ({
            ...current,
            requirements: [
              ...current.requirements.filter(
                (requirement) =>
                  !removed.some(
                    (entry) => entry.id === requirement.id,
                  ),
              ),
              ...removed,
            ],
            evaluations: [
              ...current.evaluations.filter(
                (evaluation) =>
                  !removedEvaluations.some(
                    (entry) => entry.id === evaluation.id,
                  ),
              ),
              ...removedEvaluations,
            ],
          }));
          return {
            ok: false,
            removed: [],
            removedEvaluations: [],
            error: error.message,
          };
        }
      }

      return { ok: true, removed, removedEvaluations };
    },
    [data.evaluations, data.requirements, data.wishlists, v2Synced],
  );

  const restoreRequirements = useCallback(
    async (
      requirements: WishlistRequirement[],
      evaluations: PropertyEvaluation[] = [],
    ): Promise<boolean> => {
      if (requirements.length === 0) return true;
      setData((current) => ({
        ...current,
        requirements: [
          ...current.requirements.filter(
            (requirement) =>
              !requirements.some((entry) => entry.id === requirement.id),
          ),
          ...requirements,
        ],
        evaluations: [
          ...current.evaluations.filter(
            (evaluation) =>
              !evaluations.some((entry) => entry.id === evaluation.id),
          ),
          ...evaluations,
        ],
      }));

      if (!v2Synced) return true;

      const requirementsResult = await supabase!
        .from("wishlist_requirements")
        .upsert(
          requirements.map((requirement) =>
            toRequirementV2Row(requirement, ownerId),
          ),
          { onConflict: "id" },
        );
      if (requirementsResult.error) return false;

      if (evaluations.length > 0 && evaluationsSynced) {
        const evaluationsResult = await supabase!
          .from("property_evaluations")
          .upsert(
            evaluations.map((evaluation) =>
              toEvaluationRow(evaluation, ownerId),
            ),
            { onConflict: "id" },
          );
        if (evaluationsResult.error) return false;
      }

      return true;
    },
    [evaluationsSynced, ownerId, v2Synced],
  );

  const saveTourNote = useCallback(
    (
      homeId: string,
      patch: Pick<TourNote, "rating" | "notes" | "pros" | "cons">,
    ) => {
      const note: TourNote = {
        homeId,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setData((current) => ({
        ...current,
        tourNotes: { ...current.tourNotes, [homeId]: note },
      }));
      if (!user) {
        pushMutation(() =>
          supabase!
            .from("tour_notes")
            .upsert(toTourNoteRow(note), { onConflict: "home_id" }),
        );
      }
    },
    [pushMutation, user],
  );

  const updateBudget = useCallback(
    (patch: Partial<BudgetSettings>) => {
      const nextBudget = { ...data.budget, ...patch };
      setData((current) => ({
        ...current,
        budget: { ...current.budget, ...patch },
      }));
      if (user || !hasSupabaseConfig || status !== "synced") return;
      if (budgetTimer.current) clearTimeout(budgetTimer.current);
      budgetTimer.current = setTimeout(() => {
        void supabase!
          .from("budget_settings")
          .upsert(toBudgetRow(nextBudget), { onConflict: "id" });
      }, 500);
    },
    [data.budget, status, user],
  );

  const addComparisonNote = useCallback(
    (body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const note: ComparisonNote = {
        id: newId("note"),
        body: trimmed,
        createdAt: new Date().toISOString(),
      };
      setData((current) => ({
        ...current,
        comparisonNotes: [...current.comparisonNotes, note],
      }));
      if (!user) {
        pushMutation(() =>
          supabase!.from("comparison_notes").insert({
            id: note.id,
            body: note.body,
            created_at: note.createdAt,
          }),
        );
      }
    },
    [pushMutation, user],
  );

  const saveScenarioInputs = useCallback(
    (
      inputs: BudgetInputs,
      propertyId: string | null = null,
      confirmed?: boolean,
    ) => {
      const active = pickActiveWishlist(data.wishlists);
      const existing = data.scenarios.find((scenario) =>
        propertyId
          ? scenario.propertyId === propertyId
          : scenario.propertyId === null &&
            (scenario.wishlistId === active?.id || scenario.wishlistId === null),
      );
      const scenario: BudgetScenario = {
        // Stable ids make repeated writes idempotent: a fast Enter key or two
        // quick edits cannot create duplicate property plans.
        id:
          existing?.id ??
          (propertyId
            ? `scenario-property-${propertyId}`
            : `scenario-wishlist-${active?.id ?? "default"}`),
        name:
          existing?.name ??
          (propertyId
            ? data.homes.find((home) => home.id === propertyId)?.address ??
              "Property plan"
            : "Baseline plan"),
        wishlistId: existing?.wishlistId ?? active?.id ?? null,
        propertyId,
        inputs,
        confirmed: confirmed ?? existing?.confirmed ?? false,
        updatedAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        scenarios: [
          ...current.scenarios.filter(
            (entry) =>
              entry.id !== scenario.id &&
              (!propertyId || entry.propertyId !== propertyId),
          ),
          scenario,
        ],
      }));
      pushV2(() =>
        supabase!
          .from("budget_scenarios")
          .upsert(toScenarioRow(scenario, ownerId), { onConflict: "id" }),
      );
      return scenario;
    },
    [data.homes, data.scenarios, data.wishlists, ownerId, pushV2],
  );

  const updateScenarioInputs = useCallback(
    (scenarioId: string, inputs: BudgetInputs, confirmed?: boolean) => {
      const existing = data.scenarios.find(
        (scenario) => scenario.id === scenarioId,
      );
      if (!existing) return;
      const updated: BudgetScenario = {
        ...existing,
        inputs,
        confirmed: confirmed ?? existing.confirmed,
        updatedAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        scenarios: current.scenarios.map((scenario) =>
          scenario.id === scenarioId ? updated : scenario,
        ),
      }));
      pushV2(() =>
        supabase!
          .from("budget_scenarios")
          .upsert(toScenarioRow(updated, ownerId), { onConflict: "id" }),
      );
    },
    [data.scenarios, ownerId, pushV2],
  );

  useEffect(
    () => () => {
      if (budgetTimer.current) clearTimeout(budgetTimer.current);
    },
    [],
  );

  const value = useMemo<AppData>(() => {
    const active = pickActiveWishlist(data.wishlists);
    const activeRequirements = requirementsFor(
      data.requirements,
      active?.id ?? null,
    ).filter((requirement) => requirement.featureKey !== "excludedCity");
    const exclusion = active ? exclusionRequirement(active) : null;
    const scoringRequirements = exclusion
      ? [...activeRequirements, exclusion]
      : activeRequirements;
    const progress = wishlistSetupProgress(activeRequirements);
    const savedHomes = data.homes.filter((home) => home.saved);

    const defaultScenario =
      data.scenarios.find(
        (scenario) =>
          scenario.propertyId === null &&
          (scenario.wishlistId === active?.id || scenario.wishlistId === null),
      ) ??
      data.scenarios.find((scenario) => scenario.propertyId === null) ?? {
        id: "scenario-default",
        name: "Baseline plan",
        wishlistId: active?.id ?? null,
        propertyId: null,
        inputs: DEFAULT_BUDGET_INPUTS,
        confirmed: false,
        updatedAt: "",
      };

    const scoredHomes: ScoredHome[] = data.homes.map((home) => {
      const propertyScenario = data.scenarios.find(
        (scenario) => scenario.propertyId === home.id,
      );
      const inputs = propertyScenario
        ? propertyScenario.inputs
        : inputsForProperty(
            { price: home.price, hoa: home.hoa },
            {
              downPercent: defaultScenario.inputs.downPercent,
              rate: defaultScenario.inputs.rate,
              termYears: defaultScenario.inputs.termYears,
              targetMonthly: defaultScenario.inputs.targetMonthly,
            },
          );
      const budgetEstimate = budgetEstimateInfo({
        price: home.price,
        hoaKnown:
          hoaIsKnown(home) ||
          (propertyScenario?.inputs.monthlyHoa ?? 0) > 0,
        confirmed: propertyScenario?.confirmed ?? false,
      });
      const rawMonthlyCost =
        home.price > 0 ? calculateBudget(inputs).totalMonthly : null;
      const monthlyCost =
        budgetEstimate.status === "partial" ? null : rawMonthlyCost;
      const facts = factsFromHome(home, {
        monthlyOwnershipCost: monthlyCost,
      });
      const manual = manualEvaluationMap(
        data.evaluations,
        home.id,
        active?.id ?? "",
      );
      const score = scoreRequirements(
        scoringRequirements,
        facts,
        DEFAULT_WEIGHTS,
        { manual },
      );
      return {
        home,
        facts,
        score,
        monthlyCost: rawMonthlyCost,
        budgetEstimate,
      };
    });

    const scoredSaved = scoredHomes.filter((entry) => entry.home.saved);
    const topMatches = scoredSaved
      .filter(
        (entry) => !entry.score.disqualified && entry.score.score !== null,
      )
      .sort(
        (a, b) =>
          (b.score.score ?? 0) - (a.score.score ?? 0) ||
          b.score.coverage - a.score.coverage,
      );

    const evaluationSummaries: EvaluationSummary[] = scoredSaved.map((entry) => {
      const rows = buildEvaluationRows(
        activeRequirements,
        entry.facts,
        data.evaluations,
        entry.home.id,
        active?.id ?? "",
      );
      const progress = evaluationProgress(rows);
      return {
        home: entry.home,
        answered: progress.answered,
        unanswered: progress.unanswered,
        total: progress.total,
        percent: progress.percent,
      };
    });

    const pendingEvaluations = evaluationSummaries.filter(
      (summary) => summary.total > 0 && summary.unanswered > 0,
    );

    const homesNeedingEvaluation = scoredSaved.filter(
      (entry) =>
        !entry.score.disqualified &&
        (entry.score.score === null ||
          entry.score.coverage < 50 ||
          entry.score.mustUnknown.length > 0 ||
          entry.score.dealbreakersUnknown.length > 0),
    );

    const topMatch =
      topMatches[0]?.home ??
      savedHomes[0] ??
      data.homes[0] ??
      DEFAULT_HOMES[0];

    const today = new Date().toISOString().slice(0, 10);
    const upcomingTours = data.homes.filter((home) => {
      if (home.tourStatus === "cancelled" || home.tourStatus === "toured") {
        return false;
      }
      // A dateless request is not an upcoming tour.
      return Boolean(home.tourDate && home.tourDate.slice(0, 10) >= today);
    }).length;

    const mustRequirements = activeRequirements.filter(
      (requirement) => requirement.importance === "must",
    );

    return {
      ...data,
      ready,
      status,
      configured: hasSupabaseConfig,
      user,
      authReady,
      accountReady,
      accountSynced,
      accountSyncError,
      authError,
      retryAuth,
      accountLoadError,
      accountSaveError,
      accountMirror,
      mirrorSaved,
      syncRetrying,
      retryAccountSync,
      signIn,
      signInWithGoogle,
      signUp,
      signOut,
      dismissOnboarding,
      updateDisplayName,
      sendPasswordReset,
      requestPasswordReset,
      resendConfirmation,
      deleteAccount,
      v2Synced,
      saving: pendingWrites > 0,
      topMatch,
      savedCount: savedHomes.length,
      upcomingTours,
      strongMatches: topMatches.length,
      wishlistDone: progress.configured,
      wishlistTotal: progress.total,
      mustDone: mustRequirements.filter((requirement) => requirement.configured)
        .length,
      mustTotal: mustRequirements.length,
      activeWishlist: active,
      activeRequirements,
      wishlistProgress: progress,
      scoredHomes,
      topMatches,
      homesNeedingEvaluation,
      evaluations: data.evaluations,
      evaluationsSynced,
      evaluationSummaries,
      pendingEvaluations,
      nextEvaluationHome: pendingEvaluations[0]?.home ?? null,
      defaultScenario,
      activeScenario: defaultScenario,
      getScoreForHome: (homeId: string) =>
        scoredHomes.find((entry) => entry.home.id === homeId)?.score ?? null,
      getFactsForHome: (homeId: string) =>
        scoredHomes.find((entry) => entry.home.id === homeId)?.facts ?? null,
      getEvaluationRows: (
        homeId: string,
        wishlistId: string,
        includeUnconfigured = false,
      ) => {
        const entry = scoredHomes.find(
          (candidate) => candidate.home.id === homeId,
        );
        if (!entry) return [];
        return buildEvaluationRows(
          requirementsFor(data.requirements, wishlistId).filter(
            (requirement) => requirement.featureKey !== "excludedCity",
          ),
          entry.facts,
          data.evaluations,
          homeId,
          wishlistId,
          { includeUnconfigured },
        );
      },
      getMonthlyCostForHome: (homeId: string) => {
        const entry = scoredHomes.find(
          (candidate) => candidate.home.id === homeId,
        );
        return entry && entry.budgetEstimate.status !== "partial"
          ? entry.monthlyCost
          : null;
      },
      getBudgetEstimateForHome: (homeId: string) =>
        scoredHomes.find((entry) => entry.home.id === homeId)?.budgetEstimate ??
        null,
      getBudgetScenarioForProperty: (homeId: string) =>
        data.scenarios.find((scenario) => scenario.propertyId === homeId) ??
        null,
      setEvaluation,
      addHome,
      updateHome,
      saveHomeFact,
      removeHome,
      toggleSaved,
      setTourRequested,
      toggleFavorite,
      toggleWishlistItem,
      addWishlistItem,
      createWishlist: createWishlistAction,
      renameWishlist,
      duplicateWishlist: duplicateWishlistAction,
      deleteWishlist,
      setActiveWishlist,
      updateWishlistBudget,
      addRequirement,
      updateRequirement,
      removeRequirement,
      addExcludedCity,
      removeExcludedCity,
      activateRequirements,
      bulkSetImportance,
      bulkRemoveRequirements,
      restoreRequirements,
      saveTourNote,
      updateBudget,
      addComparisonNote,
      saveScenarioInputs,
      updateScenarioInputs,
    };
  }, [
    data,
    ready,
    status,
    user,
    authReady,
    accountReady,
    accountSynced,
    accountSyncError,
    authError,
    retryAuth,
    accountLoadError,
    accountSaveError,
    accountMirror,
    mirrorSaved,
    syncRetrying,
    retryAccountSync,
    signIn,
    signInWithGoogle,
    signUp,
    signOut,
    dismissOnboarding,
    updateDisplayName,
    sendPasswordReset,
    requestPasswordReset,
    resendConfirmation,
    deleteAccount,
    v2Synced,
    evaluationsSynced,
    pendingWrites,
    setEvaluation,
    addHome,
    updateHome,
    saveHomeFact,
    removeHome,
    toggleSaved,
    setTourRequested,
    toggleFavorite,
    toggleWishlistItem,
    addWishlistItem,
    createWishlistAction,
    renameWishlist,
    duplicateWishlistAction,
    deleteWishlist,
    setActiveWishlist,
    updateWishlistBudget,
    addRequirement,
    updateRequirement,
    removeRequirement,
    addExcludedCity,
    removeExcludedCity,
    activateRequirements,
    bulkSetImportance,
    bulkRemoveRequirements,
    restoreRequirements,
    saveTourNote,
    updateBudget,
    addComparisonNote,
    saveScenarioInputs,
    updateScenarioInputs,
  ]);

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData() {
  const value = useContext(AppDataContext);
  if (!value) {
    throw new Error("useAppData must be used inside AppDataProvider");
  }
  return value;
}
