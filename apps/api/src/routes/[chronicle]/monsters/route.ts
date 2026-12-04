import { getMonsters, MONSTER_NPC_TYPE_MAP, toNpcListDto } from "@l2api/core";
import { parseNpcListParams } from "@l2api/core/query";
import {
  handleCorsOptions,
  jsonError,
  jsonList,
  parseChronicleParam,
} from "../../../responses";

// Public monster list — cleaned view, one record per unique NPC name. Every
// record is a plain `Npc` carrying `mergedIds` + `mergedCount` so consumers
// can tell at a glance when multiple raw records were collapsed. For the
// source-faithful list preserving every raw entry see
// `/api/[chronicle]/raw/monsters`.

export async function GET(
  request: Request,
  { params }: { params: Promise<{ chronicle: string }> }
) {
  const parsed = parseChronicleParam(await params);
  if (!parsed.ok) return parsed.response;

  const query = parseNpcListParams(
    new URL(request.url).searchParams,
    MONSTER_NPC_TYPE_MAP
  );
  if (!query.ok) return jsonError(query.error, 400);

  const result = getMonsters(parsed.chronicle, query.value);

  return jsonList(result.data.map(toNpcListDto), {
    total: result.total,
    limit: query.value.limit,
    offset: query.value.offset,
  });
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
