// Every API route: Hono path pattern → handler module (GET + OPTIONS).
// Keep in sync with src/routes/** when adding an endpoint.
import * as r0 from "./routes/[chronicle]/armor-sets/route";
import * as r1 from "./routes/[chronicle]/classes/[id]/route";
import * as r2 from "./routes/[chronicle]/classes/route";
import * as r3 from "./routes/[chronicle]/drops/npc/[id]/route";
import * as r4 from "./routes/[chronicle]/hennas/[id]/route";
import * as r5 from "./routes/[chronicle]/hennas/route";
import * as r6 from "./routes/[chronicle]/items/[id]/dropped-by/route";
import * as r7 from "./routes/[chronicle]/items/[id]/route";
import * as r8 from "./routes/[chronicle]/items/[id]/spoiled-by/route";
import * as r9 from "./routes/[chronicle]/items/route";
import * as r10 from "./routes/[chronicle]/locations/route";
import * as r11 from "./routes/[chronicle]/meta/item-grades/route";
import * as r12 from "./routes/[chronicle]/meta/item-types/route";
import * as r13 from "./routes/[chronicle]/meta/npc-types/route";
import * as r14 from "./routes/[chronicle]/monsters/[id]/drops/route";
import * as r15 from "./routes/[chronicle]/monsters/[id]/route";
import * as r16 from "./routes/[chronicle]/monsters/route";
import * as r17 from "./routes/[chronicle]/npcs/[id]/drops/route";
import * as r18 from "./routes/[chronicle]/npcs/[id]/route";
import * as r19 from "./routes/[chronicle]/npcs/[id]/shop/route";
import * as r20 from "./routes/[chronicle]/npcs/[id]/spawns/route";
import * as r21 from "./routes/[chronicle]/npcs/route";
import * as r22 from "./routes/[chronicle]/quests/[id]/route";
import * as r23 from "./routes/[chronicle]/quests/route";
import * as r24 from "./routes/[chronicle]/raw/monsters/[id]/route";
import * as r25 from "./routes/[chronicle]/raw/monsters/[id]/spawns/route";
import * as r26 from "./routes/[chronicle]/raw/monsters/route";
import * as r27 from "./routes/[chronicle]/raw/npcs/[id]/route";
import * as r28 from "./routes/[chronicle]/raw/npcs/route";
import * as r29 from "./routes/[chronicle]/regions/route";
import * as r30 from "./routes/openapi.json/route";

/** Shape of a route module: Web Request in, Web Response out. */
export interface RouteModule {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  GET: (request: Request, ctx: { params: Promise<any> }) => Response | Promise<Response>;
  OPTIONS: () => Response | Promise<Response>;
}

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
