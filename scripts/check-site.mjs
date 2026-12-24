import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? "dist");
const htmlFiles = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(file);
    else if (entry.isFile() && entry.name.endsWith(".html")) htmlFiles.push(file);
  }
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] ?? "";
}

function routeToFile(pathname) {
  const decoded = decodeURIComponent(pathname);
  const candidate = path.resolve(root, `.${decoded}`);
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) return null;
  return candidate;
}

const errors = [];
await collect(root);

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const relative = path.relative(root, file).split(path.sep).join("/");
  const localizedPage = /^(ko|en|ja)\//.test(relative);

  if (localizedPage) {
    if (!/<html\b[^>]*\blang=["'][^"']+["']/i.test(html)) errors.push(`${relative}: missing html lang`);
    if (!/<title\b[^>]*>\s*[^<]+\s*<\/title>/i.test(html)) errors.push(`${relative}: missing title`);
    if (!/<meta\b(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["'][^"']+["'])[^>]*>/i.test(html)) errors.push(`${relative}: missing meta description`);
    for (const property of ["og:title", "og:description", "og:image"]) {
      if (!new RegExp(`<meta\\b(?=[^>]*\\bproperty=["']${property.replace(":", "\\:")}["'])[^>]*>`, "i").test(html)) errors.push(`${relative}: missing ${property}`);
    }
    const ogImageTag = html.match(/<meta\b(?=[^>]*\bproperty=["']og:image["'])[^>]*>/i)?.[0];
    const ogImage = ogImageTag ? attribute(ogImageTag, "content") : "";
    if (ogImage.startsWith("https://jyc8369.dev/")) {
      let imagePath;
      try { imagePath = new URL(ogImage).pathname; }
      catch { imagePath = ""; }
      const imageFile = imagePath ? routeToFile(imagePath) : null;
      if (!imageFile) errors.push(`${relative}: og:image path escapes site root: ${ogImage}`);
      else {
        try {
          if (!(await stat(imageFile)).isFile()) errors.push(`${relative}: og:image file not found: ${ogImage}`);
        } catch { errors.push(`${relative}: og:image file not found: ${ogImage}`); }
        if (!/\.(png|jpe?g|webp)$/i.test(imagePath)) errors.push(`${relative}: og:image must use png, jpg, jpeg, or webp: ${ogImage}`);
      }
    }
    const canonical = html.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/i)?.[0];
    if (!canonical || !/^https:\/\//i.test(attribute(canonical, "href"))) errors.push(`${relative}: missing absolute canonical URL`);
  }

  for (const match of html.matchAll(/<a\b[^>]*>/gi)) {
    const href = attribute(match[0], "href");
    if (!href || !href.startsWith("/") || href.startsWith("//")) continue;
    let pathname;
    try { pathname = new URL(href, "https://site.invalid").pathname; }
    catch { errors.push(`${relative}: invalid internal link ${href}`); continue; }
    const target = routeToFile(pathname);
    if (!target) { errors.push(`${relative}: internal link escapes site root: ${href}`); continue; }
    const candidates = pathname.endsWith("/")
      ? [path.join(target, "index.html")]
      : [target, path.join(target, "index.html"), `${target}.html`];
    let found = false;
    for (const candidate of candidates) {
      if (!candidate.startsWith(`${root}${path.sep}`)) continue;
      try {
        const info = await stat(candidate);
        if (info.isFile()) { found = true; break; }
      } catch {}
    }
    if (!found) errors.push(`${relative}: broken internal link ${href}`);
  }
}

const sitemapFile = path.join(root, "sitemap.xml");
let sitemap = "";
try { sitemap = await readFile(sitemapFile, "utf8"); }
catch { errors.push("sitemap.xml: missing"); }
const sitemapUrls = new Set(Array.from(sitemap.matchAll(/(?:<loc>([^<]+)<\/loc>|<xhtml:link\b[^>]*\bhref="([^"]+)")/g), (match) => match[1] ?? match[2]));
for (const url of sitemapUrls) {
  let pathname;
  try {
    const parsed = new URL(url);
    if (parsed.origin !== "https://jyc8369.dev") { errors.push(`sitemap.xml: URL outside the site: ${url}`); continue; }
    pathname = parsed.pathname;
  } catch { errors.push(`sitemap.xml: invalid URL ${url}`); continue; }
  const target = routeToFile(pathname);
  const file = target && (pathname.endsWith("/") ? path.join(target, "index.html") : target);
  let html;
  try { html = file ? await readFile(file, "utf8") : null; }
  catch { html = null; }
  if (html === null) errors.push(`sitemap.xml: page does not exist: ${url}`);
  else if (/<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["'][^"']*noindex)[^>]*>/i.test(html)) errors.push(`sitemap.xml: page is noindex: ${url}`);
}

if (errors.length) {
  console.error(`Site check found ${errors.length} issue(s):\n${errors.map((error) => `- ${error}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`Site check passed: ${htmlFiles.length} HTML pages, internal links, localized page metadata, and ${sitemapUrls.size} sitemap URLs.`);
}
