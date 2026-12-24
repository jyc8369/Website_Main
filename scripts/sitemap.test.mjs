import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { generateSitemap } from "./sitemap.mjs";

const run = promisify(execFile);
const checkSite = path.resolve("scripts/check-site.mjs");

const alternates = (route) => ["ko", "en", "ja"].map((code) => `<link rel="alternate" hreflang="${code}" href="https://jyc8369.dev/${code}${route}">`).join("");
const page = (locale, route, { noindex = false } = {}) => `<!doctype html><html lang="${locale}"><head><meta name="description" content="d"><title>t</title>${noindex ? '<meta name="robots" content="noindex">' : ""}<link rel="canonical" href="https://jyc8369.dev/${locale}${route}">${alternates(route)}<meta property="og:title" content="t"><meta property="og:description" content="d"><meta property="og:image" content="https://jyc8369.dev/og.png"></head><body></body></html>`;

async function site(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "jyc8369-sitemap-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "og.png"), "");
  for (const locale of ["ko", "en", "ja"]) {
    await mkdir(path.join(root, locale, "about"), { recursive: true });
    await mkdir(path.join(root, locale, "blog"), { recursive: true });
    await writeFile(path.join(root, locale, "about", "index.html"), page(locale, "/about/"));
    await writeFile(path.join(root, locale, "blog", "index.html"), page(locale, "/blog/", { noindex: true }));
  }
  return root;
}

test("sitemap lists indexable pages with hreflang alternates and skips noindex pages", async (t) => {
  const root = await site(t);
  const { urls } = await generateSitemap({ outputDir: root });
  const xml = await readFile(path.join(root, "sitemap.xml"), "utf8");

  assert.equal(urls, 3);
  assert.match(xml, /<loc>https:\/\/jyc8369\.dev\/en\/about\/<\/loc>/);
  assert.match(xml, /<xhtml:link rel="alternate" hreflang="ja" href="https:\/\/jyc8369\.dev\/ja\/about\/"\/>/);
  assert.doesNotMatch(xml, /\/blog\//);
});

test("site check fails when a sitemap entry does not exist or is noindex", async (t) => {
  const root = await site(t);
  await generateSitemap({ outputDir: root });
  assert.ok((await run("node", [checkSite, root])).stdout.includes("Site check passed"));

  const sitemapPath = path.join(root, "sitemap.xml");
  const xml = await readFile(sitemapPath, "utf8");
  await writeFile(sitemapPath, xml.replace("</urlset>", "<url><loc>https://jyc8369.dev/en/missing/</loc></url></urlset>"));
  await assert.rejects(run("node", [checkSite, root]), (error) => /page does not exist: https:\/\/jyc8369\.dev\/en\/missing\//.test(error.stderr));

  await writeFile(sitemapPath, xml.replace("</urlset>", "<url><loc>https://jyc8369.dev/en/blog/</loc></url></urlset>"));
  await assert.rejects(run("node", [checkSite, root]), (error) => /page is noindex: https:\/\/jyc8369\.dev\/en\/blog\//.test(error.stderr));
});
