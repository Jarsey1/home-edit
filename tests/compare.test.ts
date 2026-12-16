import { describe, expect, it } from "vitest";
import { buildComparisonSummary } from "../app/lib/scoring";
import { scoreRequirements } from "../app/lib/scoring";
import { createRequirement } from "../app/lib/wishlists";
import { en, es } from "../app/lib/i18n";

const requirements = [
  createRequirement({
    id: "must-beds",
    wishlistId: "w1",
    name: "At least 3 bedrooms",
    category: "bedrooms",
    featureKey: "beds",
    type: "min",
    expectedValue: 3,
    importance: "must",
  }),
  createRequirement({
    id: "nice-pool",
    wishlistId: "w1",
    name: "Pool",
    category: "outdoor",
    featureKey: "pool",
    type: "yes",
    expectedValue: true,
    importance: "nice",
  }),
];

describe("comparison summary", () => {
  const good = {
    id: "good",
    address: "1 Good St",
    city: "Miami",
    score: scoreRequirements(requirements, { beds: 4, pool: true }),
    monthlyCost: 5_200,
  };
  const cheap = {
    id: "cheap",
    address: "2 Cheap St",
    city: "Miami",
    score: scoreRequirements(requirements, { beds: 3, pool: false }),
    monthlyCost: 3_900,
  };
  const disqualified = {
    id: "bad",
    address: "3 Bad St",
    city: "Davie",
    score: scoreRequirements(
      [
        ...requirements,
        createRequirement({
          id: "breaker",
          wishlistId: "w1",
          name: "Excluded city",
          category: "location",
          featureKey: "excludedCity",
          type: "exclude",
          expectedValue: "Davie",
          importance: "dealbreaker",
        }),
      ],
      { beds: 5, pool: true, excludedCity: "Davie, FL" },
    ),
    monthlyCost: 2_000,
  };
  const unknown = {
    id: "unknown",
    address: "4 Unknown St",
    city: "Miami",
    score: scoreRequirements(requirements, {}),
    monthlyCost: null,
  };

  it("identifies the highest-scoring eligible home and excludes dealbreakers", () => {
    const summary = buildComparisonSummary([good, cheap, disqualified, unknown]);
    expect(summary.highestScore?.id).toBe("good");
    expect(summary.highestScore?.id).not.toBe("bad");
    expect(summary.disqualified.map((entry) => entry.id)).toEqual(["bad"]);
  });

  it("finds the lowest monthly cost among eligible homes", () => {
    const summary = buildComparisonSummary([good, cheap, disqualified, unknown]);
    expect(summary.lowestCost?.id).toBe("cheap");
  });

  it("finds the home meeting the most must-haves", () => {
    const summary = buildComparisonSummary([good, cheap, disqualified]);
    expect(summary.mostMustHaves?.id).toBe("good");
  });

  it("surfaces properties without enough information", () => {
    const summary = buildComparisonSummary([unknown]);
    expect(summary.insufficient.map((entry) => entry.id)).toEqual(["unknown"]);
    expect(summary.highestScore).toBeNull();
  });

  it("lists homes with missing must-haves separately", () => {
    const missing = {
      id: "missing",
      address: "6 Missing St",
      city: "Miami",
      score: scoreRequirements(requirements, { beds: 2, pool: true }),
      monthlyCost: 4_000,
    };
    const summary = buildComparisonSummary([missing]);
    expect(summary.missingMustHaves.map((entry) => entry.id)).toEqual([
      "missing",
    ]);
  });

  it("does not name a highest home when must-haves are unverified", () => {
    const unverified = {
      id: "unverified",
      address: "7 Unverified St",
      city: "Miami",
      score: scoreRequirements(requirements, { pool: true }),
      monthlyCost: 4_000,
    };
    const summary = buildComparisonSummary([unverified]);
    expect(summary.highestScore).toBeNull();
    expect(summary.missingInformation.map((entry) => entry.id)).toEqual([
      "unverified",
    ]);
  });

  it("flags limited coverage as missing information", () => {
    const partial = {
      id: "partial",
      address: "5 Partial St",
      city: "Miami",
      score: scoreRequirements(requirements, { beds: 4 }),
      monthlyCost: 4_100,
    };
    const summary = buildComparisonSummary([partial]);
    expect(summary.missingInformation.map((entry) => entry.id)).toEqual([
      "partial",
    ]);
  });
});

describe("stress-test findings", () => {
  it("does not name a winner with an unknown dealbreaker", () => {
    const reqs = [
      ...requirements,
      createRequirement({
        id: "breaker-pool",
        wishlistId: "w1",
        name: "No pool",
        category: "outdoor",
        featureKey: "pool",
        type: "yes",
        expectedValue: false,
        importance: "dealbreaker",
      }),
    ];
    // beds met, pool (nice + dealbreaker) unknown: score 100, coverage ~71%.
    const candidate = {
      id: "unknown-breaker",
      address: "8 Unknown Breaker St",
      score: scoreRequirements(reqs, { beds: 4 }),
      monthlyCost: 4_000,
    };
    expect(candidate.score.dealbreakersUnknown).toHaveLength(1);
    const summary = buildComparisonSummary([candidate]);
    expect(summary.highestScore).toBeNull();
    expect(summary.tiedHighest).toEqual([]);
    expect(summary.missingInformation.map((e) => e.id)).toEqual(["unknown-breaker"]);
  });

  it("reports exact ties instead of picking by list order", () => {
    const a = { id: "a", address: "1 Tie St", score: scoreRequirements(requirements, { beds: 4, pool: true }), monthlyCost: 4_000 };
    const b = { id: "b", address: "2 Tie St", score: scoreRequirements(requirements, { beds: 4, pool: true }), monthlyCost: 4_000 };
    for (const order of [[a, b], [b, a]]) {
      const summary = buildComparisonSummary(order);
      expect(summary.highestScore).toBeNull();
      expect(summary.tiedHighest.map((e) => e.id)).toEqual(["a", "b"]);
    }
    // Cheaper identical home breaks the tie via cost.
    const cheaper = { ...b, monthlyCost: 3_900 };
    const summary = buildComparisonSummary([a, cheaper]);
    expect(summary.highestScore?.id).toBe("b");
    expect(summary.tiedHighest).toEqual([]);
  });
});

describe("compare copy", () => {
  it("does not claim a three-home cap that does not exist", () => {
    expect(en["homes.intro"]).not.toMatch(/up to three/i);
    expect(es["homes.intro"]).not.toMatch(/hasta tres/i);
    expect(en["compare.tiedHighest"]).toMatch(/Tied/);
    expect(es["compare.tiedHighest"]).toMatch(/Empate/);
  });
});
