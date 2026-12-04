import { getRawMonsters, MONSTER_NPC_TYPE_MAP } from "@l2api/core";
import { parseNpcListParams } from "@l2api/core/query";
import {
  handleCorsOptions,
  jsonError,
  jsonList,
  parseChronicleParam,
} from "../../../../responses";

// Raw monster list — source-faithful, preserves every raw entry. The public
// cleaned list lives at `/api/[chronicle]/monsters` and dedupes by name.
// Every raw row carries `mergedIds=[id]` and `mergedCount=1` for uniform shape.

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

  const result = getRawMonsters(parsed.chronicle, query.value);

  return jsonList(result.data, {
    total: result.total,
    limit: query.value.limit,
    offset: query.value.offset,
  });
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
