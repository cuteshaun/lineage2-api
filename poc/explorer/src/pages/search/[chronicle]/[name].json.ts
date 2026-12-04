/** Static search indexes: the list endpoints' DTO rows, content-hashed. */
import type { APIRoute } from "astro";

export async function getStaticPaths() {
  const { searchIndexes, CHRONICLE } = await import("../../../lib/build-data");
  return Object.values(searchIndexes).map((a) => ({ params: { chronicle: CHRONICLE, name: a.name }, props: { json: a.json } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(props.json as string, { headers: { "Content-Type": "application/json" } });
