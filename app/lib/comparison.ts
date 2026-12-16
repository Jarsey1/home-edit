/** Comparison selection helpers keep the mobile default predictable. */
export function defaultComparisonIds(
  homes: Array<{ id: string }>,
  count = 2,
): string[] {
  if (homes.length === 0) return [];
  return homes.slice(0, Math.max(1, Math.min(count, homes.length))).map(
    (home) => home.id,
  );
}

export function normalizeComparisonIds(
  homes: Array<{ id: string }>,
  selectedIds: string[],
  minimum = 2,
): string[] {
  const valid = homes
    .map((home) => home.id)
    .filter((id) => selectedIds.includes(id));
  if (valid.length > 0) return valid;
  return defaultComparisonIds(homes, minimum);
}

export function toggleComparisonId(
  homes: Array<{ id: string }>,
  selectedIds: string[],
  id: string,
  minimum = 2,
): string[] {
  const current = normalizeComparisonIds(homes, selectedIds, minimum);
  if (current.includes(id)) {
    if (current.length <= Math.min(minimum, homes.length)) return current;
    return current.filter((entry) => entry !== id);
  }
  return homes
    .map((home) => home.id)
    .filter((entry) => entry === id || current.includes(entry));
}

export function selectedHomes<T extends { id: string }>(
  homes: T[],
  selectedIds: string[],
  minimum = 2,
): T[] {
  const ids = normalizeComparisonIds(homes, selectedIds, minimum);
  return ids
    .map((id) => homes.find((home) => home.id === id))
    .filter((home): home is T => Boolean(home));
}

/** Preselect-all cap: beyond this many homes only the most recent are on. */
export const COMPARISON_PRESELECT_CAP = 6;

export type ComparisonSelection = {
  /**
   * "all": every saved home is preselected (cap: most recent few),
   * minus deselectedIds, plus addedIds the user tapped back on beyond
   * the cap. New homes join automatically while under the cap.
   * "explicit": the user picked a set; selectedIds is respected as-is
   * and new homes are not added behind their back.
   */
  mode: "all" | "explicit";
  deselectedIds: string[];
  addedIds: string[];
  selectedIds: string[];
};

export function allComparisonSelection(): ComparisonSelection {
  return { mode: "all", deselectedIds: [], addedIds: [], selectedIds: [] };
}

/**
 * Homes arrive oldest-first, so the most recent are at the end of the
 * list. Returns ids in list order for a stable column layout.
 */
export function preselectedComparisonIds(
  homes: Array<{ id: string }>,
  deselectedIds: string[] = [],
  addedIds: string[] = [],
  cap = COMPARISON_PRESELECT_CAP,
): string[] {
  const base = new Set(homes.slice(-Math.max(0, cap)).map((home) => home.id));
  const added = new Set(addedIds);
  const deselected = new Set(deselectedIds);
  return homes
    .map((home) => home.id)
    .filter(
      (id) => (base.has(id) || added.has(id)) && !deselected.has(id),
    );
}

export function comparisonSelectedIds(
  homes: Array<{ id: string }>,
  selection: ComparisonSelection,
): string[] {
  if (selection.mode === "all") {
    return preselectedComparisonIds(
      homes,
      selection.deselectedIds,
      selection.addedIds,
    );
  }
  const valid = homes
    .map((home) => home.id)
    .filter((id) => selection.selectedIds.includes(id));
  // An explicit set that no longer matches any saved home (all removed)
  // falls back to preselect-all rather than an empty comparison.
  return valid.length > 0 ? valid : preselectedComparisonIds(homes);
}

export function toggleComparisonSelection(
  homes: Array<{ id: string }>,
  selection: ComparisonSelection,
  id: string,
  minimum = 2,
): ComparisonSelection {
  const current = comparisonSelectedIds(homes, selection);
  const isSelected = current.includes(id);
  if (isSelected && current.length <= Math.min(minimum, homes.length)) {
    return selection;
  }
  if (selection.mode === "explicit") {
    return {
      ...selection,
      selectedIds: isSelected
        ? current.filter((entry) => entry !== id)
        : homes
            .map((home) => home.id)
            .filter((entry) => entry === id || current.includes(entry)),
    };
  }
  return isSelected
    ? {
        ...selection,
        deselectedIds: [...new Set([...selection.deselectedIds, id])],
        addedIds: selection.addedIds.filter((entry) => entry !== id),
      }
    : {
        ...selection,
        deselectedIds: selection.deselectedIds.filter(
          (entry) => entry !== id,
        ),
        addedIds: [...new Set([...selection.addedIds, id])],
      };
}

export function selectAllComparison(
  homes: Array<{ id: string }>,
): ComparisonSelection {
  return {
    mode: "all",
    deselectedIds: [],
    addedIds: homes.map((home) => home.id),
    selectedIds: [],
  };
}

/**
 * The pre-preselect storage was a plain id array, and the old screen
 * auto-saved its first-two default on mount — so a stored array equal
 * to that default (or matching fewer than two saved homes) was never
 * an explicit choice and migrates to preselect-all. Any other stored
 * set was picked by the user and is respected as explicit.
 */
export function migrateLegacyComparisonIds(
  homes: Array<{ id: string }>,
  legacyIds: string[],
): ComparisonSelection {
  const valid = homes
    .map((home) => home.id)
    .filter((id) => legacyIds.includes(id));
  const autoDefault = defaultComparisonIds(homes, 2);
  const wasAutoDefault =
    valid.length === autoDefault.length &&
    autoDefault.every((id) => valid.includes(id));
  if (valid.length < 2 || wasAutoDefault) return allComparisonSelection();
  return {
    mode: "explicit",
    deselectedIds: [],
    addedIds: [],
    selectedIds: valid,
  };
}

export function parseComparisonSelection(
  value: unknown,
): ComparisonSelection | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.mode !== "all" && record.mode !== "explicit") return null;
  const ids = (entry: unknown): string[] =>
    Array.isArray(entry)
      ? entry.filter((item): item is string => typeof item === "string")
      : [];
  return {
    mode: record.mode,
    deselectedIds: ids(record.deselectedIds),
    addedIds: ids(record.addedIds),
    selectedIds: ids(record.selectedIds),
  };
}
