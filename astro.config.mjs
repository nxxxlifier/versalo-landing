import { defineConfig } from 'astro/config';

// The page is served from https://<user>.github.io/<repo>/.
// Change these two values if the GitHub user or repository name changes.
export default defineConfig({
  site: 'https://nxxxlifier.github.io',
  base: '/versalo-landing',
  build: {
    // One HTML file with its CSS inside: no extra request blocks the first paint.
    inlineStylesheets: 'always',
  },
});
