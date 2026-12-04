import { getItems, toItemListDto } from "@l2api/core";
import { parseItemListParams } from "@l2api/core/query";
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

  const query = parseItemListParams(new URL(request.url).searchParams);
  if (!query.ok) return jsonError(query.error, 400);

  const result = getItems(parsed.chronicle, query.value);

  return jsonList(result.data.map(toItemListDto), {
    total: result.total,
    limit: query.value.limit,
    offset: query.value.offset,
  });
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
