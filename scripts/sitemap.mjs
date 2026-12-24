import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

async function localizedHtmlFiles(outputDir) {
  const files = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(target);
      else if (entry.isFile() && entry.name.endsWith(".html")) files.push(target);
    }
  }
  for (const locale of ["ko", "en", "ja"]) await visit(path.join(outputDir, locale));
  return files.sort();
}

function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/**
 * Write sitemap.xml listing every localized page that is not marked noindex,
 * with the hreflang alternates declared in the page itself.
 *
 * @param {{outputDir?: string}} options
 * @returns {Promise<{urls: number}>}
 */
export async function generateSitemap({ outputDir = "dist" } = {}) {
  const entries = [];
  for (const file of await localizedHtmlFiles(outputDir)) {
    const html = await readFile(file, "utf8");
    if (/<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="[^"]*noindex)[^>]*>/i.test(html)) continue;
    const canonical = html.match(/<link\b(?=[^>]*\brel="canonical")[^>]*\bhref="([^"]+)"/i)?.[1];
    if (!canonical) throw new Error(`[sitemap] ${path.relative(outputDir, file)} has no canonical URL.`);
    const alternates = Array.from(html.matchAll(/<link\b(?=[^>]*\brel="alternate")(?=[^>]*\bhreflang="([^"]+)")[^>]*\bhref="([^"]+)"/gi), (match) => ({ hreflang: match[1], href: match[2] }));
    entries.push({ canonical, alternates });
  }
  entries.sort((a, b) => a.canonical.localeCompare(b.canonical));
  const body = entries.map(({ canonical, alternates }) => [
    "  <url>",
    `    <loc>${escapeXml(canonical)}</loc>`,
    ...alternates.map(({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}"/>`),
    "  </url>",
  ].join("\n")).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${body}\n</urlset>\n`;
  await writeFile(path.join(outputDir, "sitemap.xml"), xml, "utf8");
  return { urls: entries.length };
}

