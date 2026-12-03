# Versalo landing page

A one-page landing page for Versalo, a fictional product that translates Shopify stores into 30 languages in one click. Built as a work sample.

Live page: https://nxxxlifier.github.io/versalo-landing/

## What is in it

- Built with [Astro](https://astro.build). The output is one static HTML file with its CSS and JavaScript inside, no client framework and no web fonts.
- The whole page lives in `src/pages/index.astro`: content at the top, markup in the middle, the signup script and styles at the bottom.
- The signup form checks the name and email in the browser and shows an error under the field that is wrong. A valid form shows a success message without reloading and runs `window.dataLayer.push({event: "generate_lead", plan: "starter"})`.
- The form does not send or store anything. There is no backend.
- `public/og.png` is the share image. It is rendered from `scripts/og.svg` with `node scripts/make-og.mjs`.

## Run it

Needs Node 22.23 or newer.

```sh
npm install
npm run dev      # local preview with live reload
npm run build    # writes the site to dist/
npm run preview  # serves dist/ at http://localhost:4321/versalo-landing/
```

## Test

```sh
npm test                                                      # builds, serves locally and tests
npm test -- https://nxxxlifier.github.io/versalo-landing/     # tests the live page
```

`tests/page.test.mjs` opens the page in headless Chrome and checks each requirement: the exact headline, three benefit blocks, the pricing card, form errors for an empty name and malformed emails, the success message without a reload, exactly one `generate_lead` event in `dataLayer`, no sideways scrolling at 320, 390, 768 and 1280 px, the meta tags, and no console errors. It needs Google Chrome; set `CHROME_PATH` if Chrome is not in the default macOS location.

## Publish

Every push to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`. In the repository settings, Pages must have its source set to "GitHub Actions".

The address is set in `astro.config.mjs` (`site` and `base`). Change both if the GitHub user or repository name changes, because the canonical link and share image address are built from them.
