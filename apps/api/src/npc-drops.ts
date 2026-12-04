import {
  getEnrichedNpcDrops,
  getMonsterById,
  getNpcById,
  toNpcDropsDto,
} from "@l2api/core";
import { jsonError, jsonOk, parseEntityParams } from "./responses";

export interface NpcDropsRouteOptions {
  /**
   * When `true`, the id must resolve to a monster (see `MONSTER_NPC_TYPES`
   * via {@link getMonsterById}); non-monster NPC ids return 404 so the
   * route mirrors the gate applied by `/monsters/[id]`.
   */
  requireMonster?: boolean;
}

/**
 * Shared GET handler for every "drops of one NPC" route:
 *   - `/api/[chronicle]/npcs/[id]/drops`
 *   - `/api/[chronicle]/drops/npc/[id]` (alias)
 *   - `/api/[chronicle]/monsters/[id]/drops` (`requireMonster: true`)
 *
 * All three return the same `NpcDropsDto` shape. Route files stay thin so
 * the alias and the monster variant can never drift from the canonical route.
 *
 * Existence contract (shared with `/items/[id]/dropped-by` etc.):
 *   - parent NPC/monster does not exist → 404
 *   - parent exists but has no drop table → 200 with `drops: []`
 */
export async function handleNpcDropsRequest(
  params: Promise<{ chronicle: string; id: string }>,
  options: NpcDropsRouteOptions = {}
): Promise<Response> {
  const parsed = parseEntityParams(await params);
  if (!parsed.ok) return parsed.response;

  const npc = options.requireMonster
    ? getMonsterById(parsed.chronicle, parsed.id)
    : getNpcById(parsed.chronicle, parsed.id);
  if (!npc) {
    const noun = options.requireMonster ? "Monster" : "NPC";
    return jsonError(`${noun} ${parsed.id} not found`, 404);
  }

  const enriched = getEnrichedNpcDrops(parsed.chronicle, parsed.id) ?? {
    npcId: npc.id,
    npcName: npc.name,
    drops: [],
  };

  return jsonOk(toNpcDropsDto(enriched));
}
