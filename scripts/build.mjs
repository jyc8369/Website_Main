import { cp, mkdir, rm } from "node:fs/promises";
import { generateBlog } from "./blog/generate.mjs";
import { generateLocalizedPages } from "./localization/generate.mjs";
import { patchStaticPages } from "./patch-static.mjs";
import { generateSitemap } from "./sitemap.mjs";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("src/pages", "dist", { recursive: true });
await cp("public", "dist", { recursive: true });
await generateLocalizedPages({ outputDir: "dist" });
const blog = await generateBlog({ contentDir: "src/content/blog", outputDir: "dist" });
await patchStaticPages({ outputDir: "dist" });
await generateSitemap({ outputDir: "dist" });
console.log(`Static site copied to dist/; generated ${blog.generated} blog post(s), skipped ${blog.skipped}.`);
if (blog.skipped) {
  console.error(`Skipped posts are missing from the site:\n${blog.skippedPosts.map(({ filePath, reason }) => `- ${filePath}: ${reason}`).join("\n")}`);
  process.exitCode = 1;
}
