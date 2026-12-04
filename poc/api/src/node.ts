/**
 * Local Node.js adapter: serves the Hono app on PORT (default 8787).
 * Run from the repository root so `data/generated` resolves.
 */
import { serve } from "@hono/node-server";
import app from "./app";

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`api listening on http://127.0.0.1:${info.port}/api`);
});
