/** Static search indexes for the list pages: the list endpoints' rows, content-hashed. */
import type { APIRoute } from "astro";

export async function getStaticPaths() {
  const { CHRONICLE, searchIndexes } = await import("@/lib/site");
  return Object.values(searchIndexes).map((a) => ({ params: { chronicle: CHRONICLE, name: a.name }, props: { json: a.json } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(props.json as string, { headers: { "Content-Type": "application/json" } });
