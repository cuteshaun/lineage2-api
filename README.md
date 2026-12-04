# Lineage 2 API

A public, read-only HTTP API for **Lineage 2 Interlude** game data — items, NPCs, monsters, drops, spoil, spawns, quests, classes, armor sets, hennas, locations and more.

## Links

* Website: https://l2api.dev
* API docs: https://docs.l2api.dev
* What you can build (l2 wiki example): https://explorer.l2api.dev
* OpenAPI: https://l2api.dev/api/openapi.json

## Quick example

```bash
curl https://l2api.dev/api/interlude/items/57
```

## Local development

Requires Node.js 20+.

Run the landing page and API (the Next.js app deployed today):
```bash
pnpm install
pnpm dev            # http://localhost:3000/api/interlude
```

Run the API on its own (the Hono app):

```bash
pnpm dev:api        # http://127.0.0.1:8787/api/interlude
```

Run the docs site:

```bash
pnpm run dev:docs
```

Run or build the explorer (a static Astro site; every page is built from the API app in-process):

```bash
pnpm dev:explorer     # http://localhost:4321/interlude
pnpm build:explorer   # apps/explorer/dist, then link and metadata checks
```

Repository layout: `packages/core` (data, DTOs, shared logic), `apps/api` (Hono API), `apps/docs` (Starlight), `apps/explorer` (static Astro explorer). See `AGENTS.md` for details.

The generated dataset is committed under `data/generated/interlude/`, so a fresh clone can run without a local datapack.

Regenerate data only when parsers change:

```bash
pnpm build:data
```

## Contributing

Issues and PRs are welcome, especially bug reports with real Lineage 2 examples, data-correctness fixes, and parser improvements.

## Disclaimer

Community project. Not affiliated with NCSoft.

## License

[MIT](LICENSE)
