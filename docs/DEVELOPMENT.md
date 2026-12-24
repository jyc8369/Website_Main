# Development guide

This guide documents the verified development and deployment workflow for the static jyc8369.dev website.

## Source layout

- `src/pages/` contains static HTML page sources, arranged by their output paths. Korean and English pages, the Japanese home and icosahedron pages, the 404 page, and the language chooser pages are authored there. The Japanese about and lab list pages, the English privacy page, and the blog pages are generated during the build.
- `public/` contains static assets copied to the output unchanged, including `assets/css/`, `assets/js/`, `assets/images/`, and the Cloudflare `_headers` file.
- `src/content/blog/YYYY/MM/english-slug/` contains one `meta.json` file with shared metadata and `ko.html`, `en.html`, and `ja.html` article bodies. The build wraps each valid body in the shared localized page template.
- `scripts/localization/generate.mjs` generates the Japanese about and lab list pages and the English privacy page during the build.
- `scripts/blog/generate.mjs` turns valid posts into article pages and blog list pages for Korean, English, and Japanese.
- `scripts/sitemap.mjs` writes `dist/sitemap.xml` from the built pages: every localized page that is not `noindex`, with its hreflang alternates. `public/robots.txt` points to it.
- `scripts/build.mjs` copies `src/pages/` and `public/` into `dist/`, then calls the localization and blog generators, applies metadata, navigation, and external-link transforms, and writes the sitemap.
- `server.mjs` serves a selected directory locally; the default directory is `dist/`.
- `wrangler.config.ts` points Cloudflare deployment at `dist/` as its static assets directory.

## Development environment

The GitHub Actions workflow uses Node.js 24 and `npm ci`. A separately supported local Node.js version or operating-system matrix is not specified in the repository; using Node.js 24 locally matches CI.

Install the locked project dependencies:

```sh
npm ci
```

## Local preview

Start a build and local server with:

```sh
npm run dev
```

This runs `npm run build` and serves `dist/` at `http://127.0.0.1:3000` by default. The server binds to `127.0.0.1` and port `3000` unless `HOST` or `PORT` is set. To serve an existing build without rebuilding, use:

```sh
npm start
```

`npm start` serves the existing `dist/` directory; build it first with `npm run build` if needed.

## Validation and build

Run the blog generator tests:

```sh
npm test
```

Build the site and check all generated HTML for broken internal links and required metadata on localized pages:

```sh
npm run build
npm run check:site
```

The site check validates local link targets using the same directory-index behavior as static hosting. It checks that every `sitemap.xml` URL exists and is not `noindex`. It checks `lang`, title, description, canonical URL, and Open Graph title, description, and image metadata on pages under `/ko/`, `/en/`, and `/ja/`. For `og:image` URLs on `jyc8369.dev`, it also verifies that the image exists in `dist/` and uses a PNG, JPG, JPEG, or WebP extension.

Build the static site into `dist/`:

```sh
npm run build
```

The build exits with a non-zero status when a post was skipped as invalid, after listing each skipped post and why.

The blog generator validates the slug, localized titles and descriptions, ISO 8601 publication timestamp, matching year/month folder, and presence of all three non-empty HTML bodies. It derives the table of contents from identified `h1`–`h3` headings and preserves the existing localized routes and previous/next navigation. For the JSON schema, HTML authoring guidance, and generated behavior, see [`src/content/blog/README.md`](../src/content/blog/README.md) and [`scripts/blog/README.md`](../scripts/blog/README.md).

## Deployment

`.github/workflows/deploy.yml` runs when changes are pushed to `main`, or when manually dispatched. It uses Node.js 24, runs `npm ci`, runs `npm test`, checks for the `CLOUDFLARE_API_TOKEN` secret in the `production` GitHub environment, builds with `npm run build`, runs `npm run check:site`, then deploys with `npx cf deploy`. The workflow requires the token; do not commit credentials.

The deployment target is Cloudflare Workers Static Assets, configured to use `dist/`. No GitHub Release or downloadable website package is defined by this repository.

## Licensing

The software source is licensed under the [MIT License](../LICENSE). Original site writing and creative works follow the scope and attribution terms in the [content license](../CONTENT-LICENSE.md). Third-party assets keep their own licenses.
