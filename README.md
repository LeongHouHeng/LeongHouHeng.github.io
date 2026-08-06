# Personal Site

Minimal CV / introduction site. Deployed to GitHub Pages at
<https://leonghouheng.github.io>.

## Search engine visibility

The site is currently **hidden from search engines**. It ships a
`<meta name="robots" content="noindex, ...">` tag, which Google and Bing honor.

Note this hides the site from search results — it does not make it private.
Anyone with the URL can still open it.

To let the site be indexed, open `build.mjs` and flip one line:

```js
const SEARCHABLE = true;
```

Commit and push; the next deploy drops the tag. Flip it back to `false` to hide
again. A one-off build can override it without editing the file:

```bash
SEARCHABLE=true npm run build
```

Search engines can take days to weeks to pick up either change.

## Local preview

```bash
npm run build && python3 -m http.server 8765 --directory dist/site
```

Then visit <http://localhost:8765>. Preview `dist/site/` rather than opening
`index.html` directly — the build is what actually gets deployed.

## Deployment

Pushing to `main` triggers `.github/workflows/pages.yml`, which runs the build
and publishes `dist/site/`. No manual step.

## Build

`npm run build` produces two things from the same sources:

- `dist/site/` — static files for GitHub Pages
- `dist/server/index.js` — a Cloudflare Worker, if the site ever needs real
  response headers or access control that Pages cannot provide

Environment overrides: `SITE_URL` sets the origin baked into the `og:image`
tags (the Pages workflow sets this automatically), and `SEARCHABLE` overrides
the indexing toggle.

## Customize

- `index.html` — content (name, about, works, CV, links)
- `styles.css` — colors, fonts, spacing
