import { getQuestById } from "@l2api/core";
import { toQuestDetailDto } from "@l2api/core";
import {
  handleCorsOptions,
  jsonError, jsonOk, parseEntityParams
} from "../../../../responses";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chronicle: string; id: string }> }
) {
  const parsed = parseEntityParams(await params);
  if (!parsed.ok) return parsed.response;

  const q = getQuestById(parsed.chronicle, parsed.id);
  if (!q) {
    return jsonError(`Quest ${parsed.id} not found`, 404);
  }

  return jsonOk(toQuestDetailDto(q, parsed.chronicle));
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
