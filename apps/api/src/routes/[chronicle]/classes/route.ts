import { getAllClasses } from "@l2api/core";
import { toClassListDto } from "@l2api/core";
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

  const list = getAllClasses(parsed.chronicle).map(toClassListDto);

  return jsonList(list, {
    total: list.length,
    limit: list.length,
    offset: 0,
  });
}
export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
