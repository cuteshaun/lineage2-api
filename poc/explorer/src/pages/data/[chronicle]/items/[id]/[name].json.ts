/** Static relationship artifacts: full drop/spoil source lists behind "Show more". */
import type { APIRoute } from "astro";

export async function getStaticPaths() {
  const { sourceArtifacts, CHRONICLE } = await import("../../../../../lib/build-data");
  return [...sourceArtifacts.values()].map((a) => ({
    params: { chronicle: CHRONICLE, id: String(a.itemId), name: a.name },
    props: { json: a.json },
  }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(props.json as string, { headers: { "Content-Type": "application/json" } });
