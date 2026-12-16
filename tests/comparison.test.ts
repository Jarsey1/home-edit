import { describe, expect, it } from "vitest";
import {
  allComparisonSelection,
  comparisonSelectedIds,
  defaultComparisonIds,
  migrateLegacyComparisonIds,
  normalizeComparisonIds,
  parseComparisonSelection,
  preselectedComparisonIds,
  selectAllComparison,
  selectedHomes,
  toggleComparisonId,
  toggleComparisonSelection,
} from "../app/lib/comparison";

const homes = [
  { id: "a", address: "A" },
  { id: "b", address: "B" },
  { id: "c", address: "C" },
  { id: "d", address: "D" },
];

describe("comparison selection", () => {
  it("defaults to two properties on narrow mobile screens", () => {
    expect(defaultComparisonIds(homes, 2)).toEqual(["a", "b"]);
  });

  it("keeps a minimum of two selected properties", () => {
    const selected = ["a", "b"];
    expect(toggleComparisonId(homes, selected, "a", 2)).toEqual(["a", "b"]);
  });

  it("adds and removes extra properties while preserving order", () => {
    const added = toggleComparisonId(homes, ["a", "b"], "d", 2);
    expect(added).toEqual(["a", "b", "d"]);
    expect(toggleComparisonId(homes, added, "b", 2)).toEqual(["a", "d"]);
  });

  it("supports three or more properties", () => {
    const selected = toggleComparisonId(
      homes,
      toggleComparisonId(homes, ["a", "b"], "c", 2),
      "d",
      2,
    );
    expect(selected).toHaveLength(4);
    expect(selectedHomes(homes, selected, 2).map((home) => home.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("normalizes stale ids after a property is removed", () => {
    expect(normalizeComparisonIds(homes, ["b", "removed"], 2)).toEqual(["b"]);
    expect(normalizeComparisonIds(homes, ["removed"], 2)).toEqual(["a", "b"]);
  });
});

describe("preselect-all comparison", () => {
  const many = Array.from({ length: 10 }, (_, index) => ({
    id: `h${index + 1}`,
  }));

  it("preselects nothing for 0 homes and the only home for 1", () => {
    expect(preselectedComparisonIds([])).toEqual([]);
    expect(preselectedComparisonIds([{ id: "only" }])).toEqual(["only"]);
    expect(comparisonSelectedIds([], allComparisonSelection())).toEqual([]);
  });

  it("preselects all of 2 and all of 5 homes", () => {
    expect(preselectedComparisonIds(homes.slice(0, 2))).toEqual(["a", "b"]);
    expect(
      preselectedComparisonIds([...homes, { id: "e" }]),
    ).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("caps preselect at the 6 most recent of 10 homes, in list order", () => {
    expect(preselectedComparisonIds(many)).toEqual([
      "h5",
      "h6",
      "h7",
      "h8",
      "h9",
      "h10",
    ]);
  });

  it("deselect sticks and does not re-preselect on re-derive", () => {
    const selection = toggleComparisonSelection(
      homes,
      allComparisonSelection(),
      "b",
    );
    expect(comparisonSelectedIds(homes, selection)).toEqual(["a", "c", "d"]);
    // Re-deriving (reopen / re-render) keeps the deselect.
    expect(comparisonSelectedIds(homes, selection)).toEqual(["a", "c", "d"]);
    // Tapping it again adds it back.
    const restored = toggleComparisonSelection(homes, selection, "b");
    expect(comparisonSelectedIds(homes, restored)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("keeps at least two selected when deselecting", () => {
    let selection = allComparisonSelection();
    selection = toggleComparisonSelection(homes, selection, "c");
    selection = toggleComparisonSelection(homes, selection, "d");
    expect(comparisonSelectedIds(homes, selection)).toEqual(["a", "b"]);
    const blocked = toggleComparisonSelection(homes, selection, "a");
    expect(blocked).toBe(selection);
    expect(comparisonSelectedIds(homes, blocked)).toEqual(["a", "b"]);
  });

  it("a newly added home joins preselect-all while under the cap", () => {
    const selection = toggleComparisonSelection(
      homes,
      allComparisonSelection(),
      "b",
    );
    const withNew = [...homes, { id: "e" }];
    expect(comparisonSelectedIds(withNew, selection)).toEqual([
      "a",
      "c",
      "d",
      "e",
    ]);
  });

  it("a newly added home is in the capped preselect as most recent", () => {
    const withNew = [...many, { id: "h11" }];
    expect(
      comparisonSelectedIds(withNew, allComparisonSelection()),
    ).toEqual(["h6", "h7", "h8", "h9", "h10", "h11"]);
  });

  it("tapping an older home beyond the cap adds it on top", () => {
    const selection = toggleComparisonSelection(
      many,
      allComparisonSelection(),
      "h1",
    );
    expect(comparisonSelectedIds(many, selection)).toEqual([
      "h1",
      "h5",
      "h6",
      "h7",
      "h8",
      "h9",
      "h10",
    ]);
  });

  it("respects an explicit selection and does not add new homes", () => {
    const explicit = migrateLegacyComparisonIds(homes, ["b", "d"]);
    expect(explicit.mode).toBe("explicit");
    expect(comparisonSelectedIds(homes, explicit)).toEqual(["b", "d"]);
    expect(
      comparisonSelectedIds([...homes, { id: "e" }], explicit),
    ).toEqual(["b", "d"]);
    const toggled = toggleComparisonSelection(homes, explicit, "a");
    expect(comparisonSelectedIds(homes, toggled)).toEqual(["a", "b", "d"]);
  });

  it("migrates the old auto-saved first-two default to preselect-all", () => {
    const migrated = migrateLegacyComparisonIds(homes, ["a", "b"]);
    expect(migrated.mode).toBe("all");
    expect(comparisonSelectedIds(homes, migrated)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(migrateLegacyComparisonIds(homes, []).mode).toBe("all");
    expect(migrateLegacyComparisonIds(homes, ["removed"]).mode).toBe("all");
  });

  it("select-all includes homes beyond the cap and keeps all-mode", () => {
    const selection = selectAllComparison(many);
    expect(selection.mode).toBe("all");
    expect(comparisonSelectedIds(many, selection)).toHaveLength(10);
  });

  it("parses stored selection and rejects garbage", () => {
    expect(
      parseComparisonSelection({
        mode: "all",
        deselectedIds: ["b", 3],
        addedIds: [],
        selectedIds: [],
      }),
    ).toEqual({
      mode: "all",
      deselectedIds: ["b"],
      addedIds: [],
      selectedIds: [],
    });
    expect(parseComparisonSelection(["a", "b"])).toBeNull();
    expect(parseComparisonSelection(null)).toBeNull();
    expect(parseComparisonSelection({ mode: "bogus" })).toBeNull();
  });
});
