// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  // Mounted at l2api.dev/docs by the l2api.dev build (scripts/build-site.mjs).
  // Keep the default `build.format` ("directory"): with "file", Starlight
  // writes every link with an .html extension.
  site: 'https://l2api.dev',
  base: '/docs',
  trailingSlash: 'never',
  integrations: [
    starlight({
      title: 'Lineage 2 API',
      description:
        'A read-only HTTP API for Lineage 2 Interlude game data — items, NPCs, monsters, drops, quests, classes, armor sets, and more.',
      // The l2api.dev favicon (served by the landing). A root-relative path
      // would get the /docs base.
      favicon: 'https://l2api.dev/favicon.ico',
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/cuteshaun/lineage2-api',
        },
      ],
      sidebar: [
        {
          label: 'Getting Started',
          items: [
            { label: 'Overview', slug: '' },
            { label: 'Endpoints', slug: 'endpoints' },
            { label: 'Code examples', slug: 'examples' },
            { label: 'OpenAPI Spec', slug: 'openapi' },
          ],
        },
        {
          label: 'More Info',
          items: [
            { label: 'Scope', slug: 'limitations' },
            { label: 'How to Contribute', slug: 'local-development' },
          ],
        },
      ],
      customCss: ['./src/styles/docs.css'],
      // The l2api.dev social preview image, as on the landing and the explorer.
      head: [
        { tag: 'meta', attrs: { property: 'og:image', content: 'https://l2api.dev/landing-icons/og-image.jpg' } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Lineage 2 Interlude API' } },
      ],
    }),
  ],
});
