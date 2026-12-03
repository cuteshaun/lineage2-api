/**
 * HTTP-level contract cases for the public API.
 *
 * Snapshot tests (tests/*.snapshot.test.ts) lock response *bodies* by calling
 * handlers in-process. These cases lock what only an HTTP client can see:
 * status codes, headers (Cache-Control, CORS, Content-Type, Allow, Location),
 * HEAD / OPTIONS / unsupported-method behaviour, trailing slashes, unknown
 * routes, ignored query params, and the public icon URLs.
 *
 * Used by scripts/audit/contract-probe.ts. Every framework or hosting change
 * (Hono port, single-domain deployment) must keep these responses identical,
 * except for differences that are explicitly approved and documented.
 *
 * Ids are real Interlude entities: 57 Adena, 235 Bone Breaker, 729 Scroll:
 * Enchant Weapon (A) (36 spoil sources), 20001 Gremlin, 30001 Lector
 * (buylist shop), 30097 Galladucci (multisell), 13003 (raw-only NPC row).
 */

export interface ContractCase {
  id: string;
  path: string;
  method?: "GET" | "HEAD" | "OPTIONS" | "POST" | "DELETE";
  headers?: Record<string, string>;
}

const C = "/api/interlude";
const PREFLIGHT = {
  Origin: "https://example.org",
  "Access-Control-Request-Method": "GET",
};

export const CONTRACT_CASES: ContractCase[] = [
  // --- Lists: filters, sorting, pagination --------------------------------
  { id: "items.list.default", path: `${C}/items` },
  {
    id: "items.list.filtered",
    path: `${C}/items?q=sword&type=weapon&grade=c&sort=-name&limit=10&offset=5`,
  },
  { id: "items.list.case-insensitive-enum", path: `${C}/items?type=WEAPON&grade=S&limit=3` },
  { id: "items.list.limit-clamped", path: `${C}/items?limit=500&offset=8700` },
  {
    id: "monsters.list.filtered",
    path: `${C}/monsters?levelMin=20&levelMax=25&npcType=Monster&sort=-level&limit=5`,
  },
  { id: "npcs.list.search", path: `${C}/npcs?q=gatekeeper&limit=5` },
  { id: "raw.npcs.list", path: `${C}/raw/npcs?limit=5&offset=100` },
  { id: "raw.monsters.list", path: `${C}/raw/monsters?limit=5&sort=id` },

  // --- Details and relations -----------------------------------------------
  { id: "items.detail", path: `${C}/items/57` },
  { id: "items.detail.ignored-param", path: `${C}/items/57?utm_source=probe&limit=5` },
  { id: "items.detail.weapon", path: `${C}/items/235` },
  { id: "items.dropped-by.page", path: `${C}/items/57/dropped-by?limit=5&offset=10` },
  { id: "items.spoiled-by", path: `${C}/items/729/spoiled-by` },
  { id: "monsters.detail", path: `${C}/monsters/20001` },
  { id: "monsters.drops", path: `${C}/monsters/20001/drops` },
  { id: "npcs.detail", path: `${C}/npcs/30001` },
  { id: "npcs.shop.buylist", path: `${C}/npcs/30001/shop` },
  { id: "npcs.shop.multisell", path: `${C}/npcs/30097/shop` },
  { id: "npcs.drops", path: `${C}/npcs/20001/drops` },
  { id: "npcs.spawns", path: `${C}/npcs/20001/spawns` },
  { id: "drops.npc", path: `${C}/drops/npc/20001` },
  { id: "raw.npcs.detail", path: `${C}/raw/npcs/13003` },
  { id: "raw.monsters.detail", path: `${C}/raw/monsters/20001` },
  { id: "raw.monsters.spawns", path: `${C}/raw/monsters/20001/spawns` },

  // --- Catalogs and meta ---------------------------------------------------
  { id: "quests.list", path: `${C}/quests` },
  { id: "quests.detail", path: `${C}/quests/1` },
  { id: "classes.list", path: `${C}/classes` },
  { id: "classes.detail", path: `${C}/classes/2` },
  { id: "hennas.list", path: `${C}/hennas` },
  { id: "hennas.detail", path: `${C}/hennas/1` },
  { id: "hennas.detail.greater-ii", path: `${C}/hennas/172` },
  { id: "locations.list", path: `${C}/locations` },
  { id: "regions.list", path: `${C}/regions` },
  { id: "armor-sets.list", path: `${C}/armor-sets` },
  { id: "meta.item-grades", path: `${C}/meta/item-grades` },
  { id: "meta.item-types", path: `${C}/meta/item-types` },
  { id: "meta.npc-types", path: `${C}/meta/npc-types` },
  { id: "openapi", path: "/api/openapi.json" },

  // --- Errors (must stay JSON + Cache-Control: no-store) -------------------
  { id: "error.items.not-found", path: `${C}/items/999999999` },
  { id: "error.items.bad-id", path: `${C}/items/abc` },
  { id: "error.items.zero-id", path: `${C}/items/0` },
  { id: "error.unknown-chronicle", path: "/api/bogus/items" },
  { id: "error.items.negative-offset", path: `${C}/items?offset=-1` },
  { id: "error.items.bad-type", path: `${C}/items?type=bogus` },
  { id: "error.items.bad-sort", path: `${C}/items?sort=bogus` },
  { id: "error.monsters.bad-level", path: `${C}/monsters?levelMin=x` },
  { id: "error.npcs.shop.not-found", path: `${C}/npcs/999999999/shop` },
  { id: "error.items.dropped-by.not-found", path: `${C}/items/999999999/dropped-by` },
  { id: "error.quests.not-found", path: `${C}/quests/999999` },
  { id: "error.classes.not-found", path: `${C}/classes/999` },
  { id: "error.hennas.not-found", path: `${C}/hennas/999` },

  // --- Methods ---------------------------------------------------------------
  { id: "head.items.detail", path: `${C}/items/57`, method: "HEAD" },
  { id: "head.items.not-found", path: `${C}/items/999999999`, method: "HEAD" },
  { id: "options.items.detail", path: `${C}/items/57`, method: "OPTIONS", headers: PREFLIGHT },
  { id: "options.items.list", path: `${C}/items`, method: "OPTIONS", headers: PREFLIGHT },
  { id: "post.items.detail", path: `${C}/items/57`, method: "POST" },
  { id: "delete.items.list", path: `${C}/items`, method: "DELETE" },

  // --- Paths outside the route table ------------------------------------------
  { id: "path.trailing-slash", path: `${C}/items/57/` },
  { id: "path.unknown-api-route", path: "/api/nope" },
  { id: "path.api-root", path: "/api" },
  { id: "path.chronicle-root", path: C },

  // --- Public icon URLs (referenced by every `iconFile` field) --------------
  { id: "icons.png", path: "/icons/etc_adena_i00.png" },
  { id: "icons.missing", path: "/icons/does-not-exist.png" },
];
