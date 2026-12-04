import { getKnownNpcTypeMap, getNpcs, toNpcListDto } from "@l2api/core";
import { parseNpcListParams } from "@l2api/core/query";
import {
  handleCorsOptions,
  jsonError,
  jsonList,
  parseChronicleParam,
} from "../../../responses";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ chronicle: string }> }
) {
  const parsed = parseChronicleParam(await params);
  if (!parsed.ok) return parsed.response;

  const query = parseNpcListParams(
    new URL(request.url).searchParams,
    getKnownNpcTypeMap(parsed.chronicle)
  );
  if (!query.ok) return jsonError(query.error, 400);

  const result = getNpcs(parsed.chronicle, query.value);

  return jsonList(result.data.map(toNpcListDto), {
    total: result.total,
    limit: query.value.limit,
    offset: query.value.offset,
  });
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
