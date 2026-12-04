import { getAllArmorSets } from "@l2api/core";
import { toArmorSetDetailDto } from "@l2api/core";
import {
  handleCorsOptions,
  jsonList, parseChronicleParam
} from "../../../responses";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chronicle: string }> }
) {
  const parsed = parseChronicleParam(await params);
  if (!parsed.ok) return parsed.response;

  const sets = getAllArmorSets(parsed.chronicle).map((s) =>
    toArmorSetDetailDto(s, parsed.chronicle)
  );

  return jsonList(sets, {
    total: sets.length,
    limit: sets.length,
    offset: 0,
  });
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
