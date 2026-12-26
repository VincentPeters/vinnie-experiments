// scripts/og-pick.mjs
//
// Pick a share image for a post out of 50 generated options.
//
//   pnpm og:pick               list every post with its current pick
//   pnpm og:pick <slug>        render 50 options to .og-options/<slug>/ and open a grid
//   pnpm og:pick <slug> <n>    save option n as og.png in the post folder, point the
//                              post's `ogImage` frontmatter at it, and render the
//                              same image as an endlessly looping og.webp beside it,
//                              plus the post-page header (art only) as
//                              public/headers/<slug>.webm and .webp (needs ffmpeg)
//
// Option 1 is the image the post gets when nothing is picked (seed = slug).
// Re-running a pick with another number replaces the earlier one; the grid marks
// the current pick, so going back is the same command with the old number.
import { readdir, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { execFile, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { renderShareImage, renderShareLoop, ART_W, ART_H, FRAME_MS, STRIP_W, STRIP_LEFT } from "../src/lib/og/render.ts";

const sharp = createRequire(import.meta.url)("sharp");
const COUNT = 50;
const HEADERS = "public/headers";

/** Raw RGB frames → VP9 WebM. The frames already close the loop, so <video loop> is seamless. */
function encodeVideo(frames, out, extra = []) {
  return new Promise((ok, fail) => {
    const ff = spawn("ffmpeg", [
      "-y", "-loglevel", "error",
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${ART_W}x${ART_H}`, "-framerate", String(1000 / FRAME_MS),
      "-i", "-",
      "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "0", "-row-mt", "1", "-pix_fmt", "yuv420p", "-an",
      ...extra, // later options win, so callers can override the defaults above
      out,
    ], { stdio: ["pipe", "inherit", "inherit"] });
    ff.on("error", fail);
    ff.on("close", (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}`))));
    for (const f of frames) ff.stdin.write(f);
    ff.stdin.end();
  });
}
const POSTS = "src/content/posts";
const [slug, pick] = process.argv.slice(2);

const field = (src, key) => src.match(new RegExp(`^${key}:\\s*["']?(.*?)["']?\\s*$`, "m"))?.[1];
// Option number recorded in ogSeed ("slug" = 1, "slug:n" = n); null when nothing is picked.
const pickedOf = (p) => {
  const s = field(p.src, "ogSeed");
  return s == null ? null : s === p.slug ? 1 : Number(s.slice(p.slug.length + 1));
};

// Same slug rule as content.config.ts: frontmatter slug, else folder name minus date.
const posts = [];
for (const dir of (await readdir(POSTS)).sort().reverse()) {
  const file = join(POSTS, dir, "index.mdx");
  const src = await readFile(file, "utf8").catch(() => null);
  if (src) posts.push({ slug: field(src, "slug") ?? dir.replace(/^\d{4}-\d{2}-\d{2}-/, ""), dir: join(POSTS, dir), file, src, title: field(src, "title") });
}

if (!slug) {
  for (const p of posts) console.log(`${(pickedOf(p) ? "option " + pickedOf(p) : "not picked").padEnd(11)} ${p.slug}`);
  console.log("\nchoose: pnpm og:pick <slug>   save: pnpm og:pick <slug> <n>");
  process.exit(0);
}

const post = posts.find((p) => p.slug === slug);
if (!post) {
  console.error(`no post with slug "${slug}" in ${POSTS}`);
  process.exit(1);
}

const seed = (n) => (n === 1 ? slug : `${slug}:${n}`);
const outDir = join(".og-options", slug);

if (pick) {
  const n = Number(pick);
  if (!Number.isInteger(n) || n < 1 || n > COUNT) {
    console.error(`option must be 1-${COUNT}`);
    process.exit(1);
  }
  // Render everything first and write only once it all succeeded, frontmatter
  // last: a failed render must not leave the post pointing at a half-made pick.
  // Always render fresh: a cached option can predate a design or title change.
  const png = await renderShareImage(seed(n), post.title);
  const { webp, art } = await renderShareLoop(seed(n), post.title, (i, t) => process.stdout.write(`\rlooping ${i}/${t}`));
  // Post-page header: the same art without the title (the page's <h1> is the title),
  // as a small looping video plus its first frame as the poster.
  const raw = { raw: { width: ART_W, height: ART_H, channels: 3 } };
  const still = await sharp(art[0], raw).webp({ quality: 85 }).toBuffer();
  const strip = await sharp(art[0], raw).extract({ left: STRIP_LEFT, top: 0, width: STRIP_W, height: ART_H }).webp({ quality: 85 }).toBuffer();

  const target = join(post.dir, "og.png");
  const loop = join(post.dir, "og.webp");
  await writeFile(target, png);
  await writeFile(loop, webp);
  await mkdir(HEADERS, { recursive: true });
  await writeFile(join(HEADERS, `${slug}.webp`), still);
  await writeFile(join(HEADERS, `${slug}-sm.webp`), strip);
  // Record the seed beside the image, so the pick can be re-rendered after a title or design change.
  const fm = post.src.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1];
  const set = (src, key, value) =>
    new RegExp(`^${key}:`, "m").test(src) ? src.replace(new RegExp(`^${key}:.*$`, "m"), () => `${key}: ${value}`) : `${src.trimEnd()}\n${key}: ${value}`;
  const nextFm = set(set(fm, "ogImage", "./og.png"), "ogSeed", `"${seed(n)}"`);
  await writeFile(post.file, post.src.replace(fm, () => nextFm));
  console.log(`\nsaved option ${n} → ${target}, loop → ${loop}`);
  const video = join(HEADERS, `${slug}.webm`);
  const small = join(HEADERS, `${slug}-sm.webm`);
  // Drop the previous pick's videos first: if encoding fails, the page falls
  // back to the new still poster instead of playing the old art.
  await Promise.all([rm(video, { force: true }), rm(small, { force: true })]);
  try {
    await encodeVideo(art, video);
    // Homepage ribbon segment: a full-resolution portrait slice of the same loop.
    await encodeVideo(art, small, ["-vf", `crop=${STRIP_W}:${ART_H}:${STRIP_LEFT}:0`, "-crf", "42"]); // loads on hover only
    console.log(`saved header → ${video}, listing loop → ${small}`);
  } catch (err) {
    // ffmpeg creates its output on start: a mid-encode failure leaves a partial file.
    await Promise.all([rm(video, { force: true }), rm(small, { force: true })]);
    console.warn(`header video skipped (${err.message}); the page falls back to the still poster`);
  }
} else {
  await mkdir(outDir, { recursive: true });
  for (let n = 1; n <= COUNT; n++) {
    await writeFile(join(outDir, `${n}.png`), await renderShareImage(seed(n), post.title));
    process.stdout.write(`\rrendered ${n}/${COUNT}`);
  }
  const current = pickedOf(post);
  const cards = Array.from({ length: COUNT }, (_, i) => i + 1)
    .map((n) => `<figure data-n="${n}"${n === current ? " class=current" : ""}><img src="${n}.png" loading="lazy"><figcaption>${n}${n === current ? " · current pick" : ""}</figcaption></figure>`)
    .join("\n");
  await writeFile(
    join(outDir, "index.html"),
    `<!doctype html><meta charset="utf-8"><title>og: ${slug}</title>
<style>
  body { margin: 0; padding: 24px; background: #111; color: #eee; font: 14px system-ui; }
  p { margin: 0 0 16px; } code { background: #333; padding: 2px 6px; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px; }
  figure { margin: 0; cursor: pointer; } img { width: 100%; display: block; }
  figure:hover img { outline: 3px solid #fff; } figcaption { padding: 4px 0; }
  .current img { outline: 3px solid #f5c400; } .current figcaption { color: #f5c400; }
</style>
<p>${current ? `Current pick: option ${current} (yellow). ` : "Nothing picked yet. "}Click an option to copy its command, then run it: <code id="cmd">pnpm og:pick ${slug} &lt;n&gt;</code></p>
<main>${cards}</main>
<script>
  document.querySelector("main").onclick = (e) => {
    const n = e.target.closest("figure")?.dataset.n;
    if (!n) return;
    const cmd = "pnpm og:pick ${slug} " + n;
    navigator.clipboard.writeText(cmd);
    document.getElementById("cmd").textContent = cmd + "  (copied)";
  };
</script>`,
  );
  const html = resolve(outDir, "index.html");
  console.log(`\nopen ${html}`);
  execFile(process.platform === "win32" ? "explorer.exe" : "open", [html], () => {});
}
