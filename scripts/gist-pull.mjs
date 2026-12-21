// scripts/gist-pull.mjs
//
//   pnpm gist:pull          refresh the snapshot of every gist a post embeds
//   pnpm gist:pull <id>...  refresh (or add) the snapshot of these gists
//
// <Gist> renders from src/data/gists/<id>.json, so builds never call the GitHub
// API (anonymous calls from CI runners hit the shared rate limit, and the
// Actions token is not accepted by the gists API). Run this after editing a
// gist, then commit the JSON.
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const OUT = "src/data/gists";

async function embeddedIds(dir = "src/content") {
  const ids = new Set();
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !/\.mdx?$/.test(entry.name)) continue;
    const src = await readFile(join(entry.parentPath, entry.name), "utf8");
    for (const m of src.matchAll(/<Gist\s[^>]*id="([0-9a-f]+)"/g)) ids.add(m[1]);
  }
  return [...ids];
}

// A token only raises the rate limit; public gists read fine without one.
let token = process.env.GITHUB_TOKEN;
if (!token) {
  try {
    token = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {}
}

const ids = process.argv.length > 2 ? process.argv.slice(2) : await embeddedIds();
if (ids.length === 0) console.log("no <Gist> embeds found");
await mkdir(OUT, { recursive: true });
for (const id of ids) {
  if (!/^[0-9a-f]+$/.test(id)) throw new Error(`not a gist id: ${id}`);
  const res = await fetch(`https://api.github.com/gists/${id}`, {
    headers: { Accept: "application/vnd.github+json", ...(token && { Authorization: `Bearer ${token}` }) },
  });
  if (!res.ok) throw new Error(`gist ${id}: HTTP ${res.status}`);
  const gist = await res.json();
  const files = Object.fromEntries(
    Object.values(gist.files).map((f) => {
      if (f.truncated) throw new Error(`gist ${id}: ${f.filename} is too large for the API; split it`);
      return [f.filename, { filename: f.filename, content: f.content }];
    }),
  );
  await writeFile(join(OUT, `${id}.json`), JSON.stringify({ html_url: gist.html_url, files }, null, 2) + "\n");
  console.log(`saved ${OUT}/${id}.json (${Object.keys(files).length} files)`);
}
