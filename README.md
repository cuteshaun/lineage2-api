# Lineage 2 API

A public, read-only HTTP API for **Lineage 2 Interlude** game data — items, NPCs, monsters, drops, spoil, spawns, quests, classes, armor sets, hennas, locations and more.

## Links

* Website: https://l2api.dev
* API docs: https://l2api.dev/docs
* What you can build (l2 wiki example): https://l2api.dev/explorer/interlude
* OpenAPI: https://l2api.dev/api/openapi.json

## Quick example

```bash
curl https://l2api.dev/api/interlude/items/57
```

## Local development

Requires Node.js 24 and pnpm 10 or newer. `package.json` pins the versions for local work, CI and production; pnpm switches to the pinned one by itself.

Run the API (the Hono app):

```bash
pnpm install
pnpm dev            # http://127.0.0.1:8787/api/interlude/items/57 (same as pnpm dev:api)
```

Run or build the landing page (static Astro, no client JavaScript besides analytics):

```bash
pnpm dev:web        # http://localhost:4321
pnpm build:site     # landing, docs, explorer and the API function, assembled and checked in .vercel/output
```

Run the docs site:

```bash
pnpm dev:docs       # http://localhost:4321/docs
```

Run or build the explorer (a static Astro site; every page is built from the API app in-process):

```bash
pnpm dev:explorer     # http://localhost:4321/explorer/interlude
pnpm build:explorer   # apps/explorer/dist, then link and metadata checks
```

Repository layout: `packages/core` (data, DTOs, shared logic), `apps/api` (Hono API), `apps/web` (landing), `apps/docs` (Starlight), `apps/explorer` (static Astro explorer). See `AGENTS.md` for details.

The generated dataset is committed under `data/generated/interlude/`, so a fresh clone can run without a local datapack.

Rebuild it only when a parser, a manual override or a source changes. That needs a local copy of the datapack:

```bash
export L2API_DATAPACK_INTERLUDE=/path/to/aCis_382_LATEST_STABLE
pnpm build:data                     # stops if a source or a result differs from data/sources/interlude.json
pnpm build:data --update-manifest   # accepts the differences
pnpm verify:data                    # checks the committed dataset, needs no datapack
```

How this works, and how to see what a change means for users of the API: [`docs/data-sources.md`](docs/data-sources.md#rebuild-and-check). You can change a parser [without the datapack](docs/data-sources.md#contributing-without-the-datapack): the maintainer rebuilds the dataset.

## Contributing

Issues and PRs are welcome, especially bug reports with real Lineage 2 examples, data-correctness fixes, and parser improvements.

## Disclaimer

Community project. Not affiliated with NCSoft.

## License

[MIT](LICENSE)
