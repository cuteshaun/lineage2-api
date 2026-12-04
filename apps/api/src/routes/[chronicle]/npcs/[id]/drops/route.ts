import { handleNpcDropsRequest } from "../../../../../npc-drops";
import { handleCorsOptions } from "../../../../../responses";

// Canonical "drops of one NPC" route. Shares its handler with the
// `/drops/npc/[id]` alias and `/monsters/[id]/drops`.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chronicle: string; id: string }> }
) {
  return handleNpcDropsRequest(params);
}

export async function OPTIONS(): Promise<Response> {
  return handleCorsOptions();
}
