import { getNpcById } from "@l2api/core";
import { toNpcDetailDto } from "@l2api/core";
import {
  handleCorsOptions,
  jsonError,
  jsonOk,
  parseEntityParams,
} from "../../../../responses";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chronicle: string; id: string }> }
) {
  const parsed = parseEntityParams(await params);
  if (!parsed.ok) return parsed.response;

  const npc = getNpcById(parsed.chronicle, parsed.id);
  if (!npc) {
    return jsonError(`NPC ${parsed.id} not found`, 404);
  }

  return jsonOk(toNpcDetailDto(npc, parsed.chronicle));
}

export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
