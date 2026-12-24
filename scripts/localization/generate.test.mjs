import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateLocalizedPages } from "./generate.mjs";

test("generates localized pages into the requested output directory", async (t) => {
  const outputDir = await mkdtemp(path.join(os.tmpdir(), "jyc8369-localized-"));
  t.after(() => rm(outputDir, { recursive: true, force: true }));

  await generateLocalizedPages({ outputDir });

  const about = await readFile(path.join(outputDir, "ja", "about", "index.html"), "utf8");
  const lab = await readFile(path.join(outputDir, "ja", "lab", "index.html"), "utf8");
  const privacy = await readFile(path.join(outputDir, "en", "privacy", "index.html"), "utf8");

  assert.match(about, /<html lang="ja">/);
  assert.match(about, /href="\/en\/about\/"/);
  assert.match(lab, /href="\/ja\/lab\/regular-icosahedron\/"/);
  assert.match(privacy, /Privacy information for jyc8369\.dev/);
  assert.match(privacy, /jsDelivr/);
});
