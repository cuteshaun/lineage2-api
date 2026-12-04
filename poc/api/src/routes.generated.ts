// Generated from src/app/api/**/route.ts — every existing Next.js route
// handler, mounted unchanged. Regenerate if routes are added.
import type { RouteModule } from "./types";
import * as r0 from "../../../src/app/api/[chronicle]/armor-sets/route";
import * as r1 from "../../../src/app/api/[chronicle]/classes/[id]/route";
import * as r2 from "../../../src/app/api/[chronicle]/classes/route";
import * as r3 from "../../../src/app/api/[chronicle]/drops/npc/[id]/route";
import * as r4 from "../../../src/app/api/[chronicle]/hennas/[id]/route";
import * as r5 from "../../../src/app/api/[chronicle]/hennas/route";
import * as r6 from "../../../src/app/api/[chronicle]/items/[id]/dropped-by/route";
import * as r7 from "../../../src/app/api/[chronicle]/items/[id]/route";
import * as r8 from "../../../src/app/api/[chronicle]/items/[id]/spoiled-by/route";
import * as r9 from "../../../src/app/api/[chronicle]/items/route";
import * as r10 from "../../../src/app/api/[chronicle]/locations/route";
import * as r11 from "../../../src/app/api/[chronicle]/meta/item-grades/route";
import * as r12 from "../../../src/app/api/[chronicle]/meta/item-types/route";
import * as r13 from "../../../src/app/api/[chronicle]/meta/npc-types/route";
import * as r14 from "../../../src/app/api/[chronicle]/monsters/[id]/drops/route";
import * as r15 from "../../../src/app/api/[chronicle]/monsters/[id]/route";
import * as r16 from "../../../src/app/api/[chronicle]/monsters/route";
import * as r17 from "../../../src/app/api/[chronicle]/npcs/[id]/drops/route";
import * as r18 from "../../../src/app/api/[chronicle]/npcs/[id]/route";
import * as r19 from "../../../src/app/api/[chronicle]/npcs/[id]/shop/route";
import * as r20 from "../../../src/app/api/[chronicle]/npcs/[id]/spawns/route";
import * as r21 from "../../../src/app/api/[chronicle]/npcs/route";
import * as r22 from "../../../src/app/api/[chronicle]/quests/[id]/route";
import * as r23 from "../../../src/app/api/[chronicle]/quests/route";
import * as r24 from "../../../src/app/api/[chronicle]/raw/monsters/[id]/route";
import * as r25 from "../../../src/app/api/[chronicle]/raw/monsters/[id]/spawns/route";
import * as r26 from "../../../src/app/api/[chronicle]/raw/monsters/route";
import * as r27 from "../../../src/app/api/[chronicle]/raw/npcs/[id]/route";
import * as r28 from "../../../src/app/api/[chronicle]/raw/npcs/route";
import * as r29 from "../../../src/app/api/[chronicle]/regions/route";
import * as r30 from "../../../src/app/api/openapi.json/route";

export const ROUTES: Array<[path: string, module: RouteModule]> = [
  ["/api/:chronicle/armor-sets", r0],
  ["/api/:chronicle/classes/:id", r1],
  ["/api/:chronicle/classes", r2],
  ["/api/:chronicle/drops/npc/:id", r3],
  ["/api/:chronicle/hennas/:id", r4],
  ["/api/:chronicle/hennas", r5],
  ["/api/:chronicle/items/:id/dropped-by", r6],
  ["/api/:chronicle/items/:id", r7],
  ["/api/:chronicle/items/:id/spoiled-by", r8],
  ["/api/:chronicle/items", r9],
  ["/api/:chronicle/locations", r10],
  ["/api/:chronicle/meta/item-grades", r11],
  ["/api/:chronicle/meta/item-types", r12],
  ["/api/:chronicle/meta/npc-types", r13],
  ["/api/:chronicle/monsters/:id/drops", r14],
  ["/api/:chronicle/monsters/:id", r15],
  ["/api/:chronicle/monsters", r16],
  ["/api/:chronicle/npcs/:id/drops", r17],
  ["/api/:chronicle/npcs/:id", r18],
  ["/api/:chronicle/npcs/:id/shop", r19],
  ["/api/:chronicle/npcs/:id/spawns", r20],
  ["/api/:chronicle/npcs", r21],
  ["/api/:chronicle/quests/:id", r22],
  ["/api/:chronicle/quests", r23],
  ["/api/:chronicle/raw/monsters/:id", r24],
  ["/api/:chronicle/raw/monsters/:id/spawns", r25],
  ["/api/:chronicle/raw/monsters", r26],
  ["/api/:chronicle/raw/npcs/:id", r27],
  ["/api/:chronicle/raw/npcs", r28],
  ["/api/:chronicle/regions", r29],
  ["/api/openapi.json", r30],
];
