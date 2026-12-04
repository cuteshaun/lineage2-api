/**
 * Local Node.js server for the API: `pnpm dev:api` (port 8787 by default).
 * Reads the dataset from the repository root regardless of the working
 * directory (L2API_ROOT, see @l2api/core chronicle-config).
 */
import path from "node:path";
import { serve } from "@hono/node-server";
import app from "./app";

process.env.L2API_ROOT ??= path.resolve(__dirname, "../../..");
const port = Number(process.env.PORT ?? 8787);

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`API on http://127.0.0.1:${info.port}/api`);
});
