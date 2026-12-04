/**
 * Pure list-query semantics shared by the API and browser clients.
 *
 * Filtering, sorting and pagination for `/items`, `/npcs`, `/monsters` and
 * the raw NPC lists. The API runs these over full records; the static
 * explorer runs the very same functions in the browser over the list DTO
 * rows it ships as search indexes. Every field used here is present in
 * `ItemListDto` / `NpcListDto`, so both produce identical pages.
 *
 * Browser-safe: no Node imports, no dataset access. Keep it that way.
 */

export type SortDirection = "asc" | "desc";

export type ItemSortField = "id" | "name" | "grade";
export type NpcSortField = "id" | "name" | "level";

export interface SortSpec<F extends string> {
  field: F;
  direction: SortDirection;
}

export interface ListResult<T> {
  data: T[];
  total: number;
}

export interface ItemListOptions {
  limit: number;
  offset: number;
  q?: string | null;
  type?: string | null;
  grade?: string | null;
  sort?: SortSpec<ItemSortField> | null;
}

export interface NpcListOptions {
  limit: number;
  offset: number;
  q?: string | null;
  levelMin?: number | null;
  levelMax?: number | null;
  /** Canonical (PascalCase) npcType. Validation must happen at the route layer. */
  npcType?: string | null;
  sort?: SortSpec<NpcSortField> | null;
}

/** Minimal row shape the item query needs (satisfied by `Item` and `ItemListDto`). */
export interface ItemQueryRow {
  id: number;
  name: string;
  type: string;
  grade: string;
}

/** Minimal row shape the NPC query needs (satisfied by `Npc` and `NpcListDto`). */
export interface NpcQueryRow {
  id: number;
  name: string;
  level: number | null;
  npcType: string | null;
}

/**
 * NPC types that count as "monsters" for the /monsters endpoint.
 * Derived from the schema survey of aCis Interlude NPC data — these are the
 * `npcType` values that represent killable, lootable, hostile-or-quasi-hostile
 * world entities (not merchants, gatekeepers, etc.).
 */
export const MONSTER_NPC_TYPES = new Set([
  "Monster",
  "RaidBoss",
  "GrandBoss",
  "FestivalMonster",
  "RiftInvader",
  "PenaltyMonster",
  "FriendlyMonster",
  "FeedableBeast",
  "TamedBeast",
  "Chest",
  "HalishaChest",
]);

/** Lowercase monster npcType → canonical form, for case-insensitive validation. */
export const MONSTER_NPC_TYPE_MAP: Map<string, string> = new Map(
  [...MONSTER_NPC_TYPES].map((t) => [t.toLowerCase(), t])
);

/** True when an npcType belongs on the /monsters surface. */
export function isMonsterNpcType(npcType: string | null | undefined): boolean {
  return npcType != null && MONSTER_NPC_TYPES.has(npcType);
}

/**
 * Lineage-grade rank order. Used by both the `/meta/item-grades` listing and
 * `/items?sort=grade`, so the two stay in lockstep. Unknown grades sort after
 * the known ones (alphabetically among themselves) — see `gradeRank()`.
 */
export const ITEM_GRADE_ORDER = ["none", "d", "c", "b", "a", "s"] as const;

const GRADE_RANK = new Map<string, number>(
  ITEM_GRADE_ORDER.map((g, i) => [g, i])
);

/** Returns the rank of a grade, or `Infinity` if it's not a known grade. */
export function gradeRank(grade: string): number {
  return GRADE_RANK.get(grade) ?? Number.POSITIVE_INFINITY;
}

// Collation is pinned to "en-US" so a browser in any locale orders names
// exactly like the API (Node's default ICU locale is en-US).
const COLLATION_LOCALE = "en-US";

const ASCII = (a: string, b: string) =>
  a.toLowerCase().localeCompare(b.toLowerCase(), COLLATION_LOCALE);

/**
 * Stable comparator for `Item.level`-style nullable numerics. `null` always
 * sorts last regardless of direction so that pagination stays predictable.
 */
function compareNullableNumber(
  a: number | null,
  b: number | null,
  direction: SortDirection
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return direction === "asc" ? a - b : b - a;
}

// When the primary sort key is equal, fall back to `id` ascending so that
// pagination is deterministic across repeated requests. The tie-breaker is
// always ascending regardless of the primary sort direction — that way two
// rows that tie sort identically whether the user asked for `asc` or `desc`,
// which matches the convention used by Postgres `ORDER BY x DESC, id ASC`.
function itemComparator(
  spec: SortSpec<ItemSortField>
): (a: ItemQueryRow, b: ItemQueryRow) => number {
  const sign = spec.direction === "asc" ? 1 : -1;
  switch (spec.field) {
    case "id":
      return (a, b) => sign * (a.id - b.id);
    case "name":
      return (a, b) => {
        const cmp = ASCII(a.name, b.name);
        if (cmp !== 0) return sign * cmp;
        return a.id - b.id;
      };
    case "grade":
      return (a, b) => {
        const cmp = gradeRank(a.grade) - gradeRank(b.grade);
        if (cmp !== 0) return sign * cmp;
        // Tie-break unknown grades alphabetically, then by id for stability.
        const tieGrade = a.grade.localeCompare(b.grade, COLLATION_LOCALE);
        if (tieGrade !== 0) return sign * tieGrade;
        return a.id - b.id;
      };
  }
}

function npcComparator(
  spec: SortSpec<NpcSortField>
): (a: NpcQueryRow, b: NpcQueryRow) => number {
  const sign = spec.direction === "asc" ? 1 : -1;
  switch (spec.field) {
    case "id":
      return (a, b) => sign * (a.id - b.id);
    case "name":
      return (a, b) => {
        const cmp = ASCII(a.name, b.name);
        if (cmp !== 0) return sign * cmp;
        return a.id - b.id;
      };
    case "level":
      return (a, b) => {
        const cmp = compareNullableNumber(a.level, b.level, spec.direction);
        if (cmp !== 0) return cmp;
        return a.id - b.id;
      };
  }
}

function paginate<T>(arr: T[], limit: number, offset: number): T[] {
  return arr.slice(offset, offset + limit);
}

function matchesQuery(name: string, q: string): boolean {
  return name.toLowerCase().includes(q);
}

/** Filter → sort → paginate, never mutating `all`. */
export function queryItems<T extends ItemQueryRow>(
  all: T[],
  options: ItemListOptions
): ListResult<T> {
  const q = options.q?.trim().toLowerCase() || null;
  const type = options.type?.trim().toLowerCase() || null;
  const grade = options.grade?.trim().toLowerCase() || null;

  const filtered =
    q || type || grade
      ? all.filter((i) => {
          if (q && !matchesQuery(i.name, q)) return false;
          if (type && i.type !== type) return false;
          if (grade && i.grade !== grade) return false;
          return true;
        })
      : all;

  // Copy before sorting so the caller's array is never mutated.
  const sorted = options.sort
    ? [...filtered].sort(itemComparator(options.sort))
    : filtered;

  return {
    data: paginate(sorted, options.limit, options.offset),
    total: sorted.length,
  };
}

/** Filter → sort → paginate, never mutating `source`. */
export function queryNpcs<T extends NpcQueryRow>(
  source: T[],
  options: NpcListOptions
): ListResult<T> {
  const q = options.q?.trim().toLowerCase() || null;
  const levelMin = options.levelMin ?? null;
  const levelMax = options.levelMax ?? null;
  const npcType = options.npcType ?? null;

  const filtered =
    !q && levelMin === null && levelMax === null && !npcType
      ? source
      : source.filter((n) => {
          if (q && !matchesQuery(n.name, q)) return false;
          if (levelMin !== null && (n.level === null || n.level < levelMin))
            return false;
          if (levelMax !== null && (n.level === null || n.level > levelMax))
            return false;
          if (npcType && n.npcType !== npcType) return false;
          return true;
        });

  const sorted = options.sort
    ? [...filtered].sort(npcComparator(options.sort))
    : filtered;

  return {
    data: paginate(sorted, options.limit, options.offset),
    total: sorted.length,
  };
}
