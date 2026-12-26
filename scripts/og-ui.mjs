// scripts/og-ui.mjs
//
//   pnpm og:ui    local dashboard for share-image picks: every post with its current
//                 pick, the 50 options per post, click one and save. Saving runs
//                 `og-pick.mjs <slug> <n>`, so the CLI and the dashboard do the same thing.
//
// Local only: binds to 127.0.0.1. Options render on demand and are kept in memory,
// so restart the dashboard after a design change.
import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawn, execFile } from "node:child_process";
import { renderShareImage } from "../src/lib/og/render.ts";

const POSTS = "src/content/posts";
const COUNT = 50; // same as og-pick.mjs
const PORT = 4400;

const field = (src, key) => src.match(new RegExp(`^${key}:\\s*["']?(.*?)["']?\\s*$`, "m"))?.[1];

// Re-read on every request, so the dashboard shows picks made from the CLI too.
async function posts() {
  const out = [];
  for (const dir of (await readdir(POSTS)).sort().reverse()) {
    const src = await readFile(join(POSTS, dir, "index.mdx"), "utf8").catch(() => null);
    if (!src) continue;
    const slug = field(src, "slug") ?? dir.replace(/^\d{4}-\d{2}-\d{2}-/, "");
    const s = field(src, "ogSeed");
    out.push({
      slug,
      dir: join(POSTS, dir),
      title: field(src, "title"),
      date: dir.slice(0, 10),
      picked: s == null ? null : s === slug ? 1 : Number(s.slice(slug.length + 1)),
    });
  }
  return out;
}

const cache = new Map(); // "slug:n:title" → PNG
async function option(post, n) {
  const key = `${post.slug}:${n}:${post.title}`;
  if (!cache.has(key)) {
    const png = renderShareImage(n === 1 ? post.slug : `${post.slug}:${n}`, post.title);
    png.catch(() => cache.delete(key)); // a failed render is retried on the next request
    cache.set(key, png);
  }
  return cache.get(key);
}

let saving = null; // one save at a time: each one renders two videos
function save(post, n) {
  return new Promise((ok) => {
    let log = "";
    const child = spawn(process.execPath, ["scripts/og-pick.mjs", post.slug, String(n)]);
    child.stdout.on("data", (d) => (log += d));
    child.stderr.on("data", (d) => (log += d));
    child.on("close", (code) => ok({ ok: code === 0, log: log.replace(/\r[^\n]*(?=\r)/g, "") }));
  });
}

const send = (res, code, body, type = "text/plain; charset=utf-8") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
};

createServer(async (req, res) => {
  try {
    // Only this machine's own browser tab: a foreign Host is a DNS-rebinding page.
    if (![`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(req.headers.host)) return send(res, 403, "local dashboard only");
    const url = new URL(req.url, "http://x");
    const list = await posts();
    const find = (slug) => list.find((p) => p.slug === slug);
    let m;

    if (url.pathname === "/") return send(res, 200, PAGE, "text/html; charset=utf-8");
    if (url.pathname === "/api/posts")
      return send(res, 200, JSON.stringify({ posts: list.map(({ dir, ...p }) => p), count: COUNT, saving }), "application/json");

    if ((m = url.pathname.match(/^\/opt\/([^/]+)\/(\d+)\.png$/))) {
      const post = find(m[1]);
      const n = Number(m[2]);
      if (!post || n < 1 || n > COUNT) return send(res, 404, "no such option");
      return send(res, 200, await option(post, n), "image/png");
    }
    if ((m = url.pathname.match(/^\/current\/([^/]+)\.(png|webp)$/))) {
      const post = find(m[1]);
      const file = post && (await readFile(join(post.dir, `og.${m[2]}`)).catch(() => null));
      return file ? send(res, 200, file, `image/${m[2]}`) : send(res, 404, "not picked");
    }
    if (url.pathname === "/api/pick" && req.method === "POST") {
      // A JSON content type forces a CORS preflight, which this server never
      // grants, so another site cannot post a pick from the user's browser.
      if (req.headers["content-type"] !== "application/json") return send(res, 415, "json only");
      let body = "";
      for await (const chunk of req) body += chunk;
      const { slug, n } = JSON.parse(body || "{}");
      const post = find(slug);
      if (!post || !Number.isInteger(n) || n < 1 || n > COUNT) return send(res, 400, "bad pick");
      if (saving) return send(res, 409, `still saving ${saving.slug}`);
      saving = { slug, n };
      const result = await save(post, n).finally(() => (saving = null));
      return send(res, result.ok ? 200 : 500, JSON.stringify(result), "application/json");
    }
    send(res, 404, "not found");
  } catch (err) {
    send(res, 500, String(err?.stack ?? err));
  }
}).on("error", (err) => {
  // A second dev server (or a manual og:ui) finds the dashboard already up: fine.
  if (err.code !== "EADDRINUSE") throw err;
  console.log(`og dashboard already running on http://127.0.0.1:${PORT}/`);
  process.exit(0);
}).listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log(`og dashboard → ${url}  (ctrl+c to stop)`);
  if (!process.argv.includes("--no-open")) execFile(process.platform === "win32" ? "explorer.exe" : "open", [url], () => {});
});

const PAGE = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>share images</title>
<style>
  :root { --paper: #fcf8f0; --subtle: #f3ede1; --ink: #0b1c2c; --muted: #5a6470; --line: #0b1c2c22; --mark: #f5c400; --signal: #b3261e;
    font: 14px/1.4 ui-monospace, "Cascadia Mono", Consolas, monospace; color: var(--ink); background: var(--paper); }
  * { box-sizing: border-box; }
  body { margin: 0; display: grid; grid-template-columns: 300px 1fr; min-height: 100vh; }
  aside { border-right: 1px solid var(--line); padding: 20px 0; position: sticky; top: 0; height: 100vh; overflow: auto; }
  aside h1 { font-size: 14px; margin: 0 20px 16px; }
  aside button { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 64px 1fr; gap: 10px; align-items: center;
    width: 100%; padding: 8px 20px; cursor: pointer; }
  aside button:hover, aside button:focus-visible { background: var(--subtle); }
  aside button[aria-current] { background: var(--subtle); box-shadow: inset 3px 0 var(--ink); }
  aside .thumb { width: 64px; aspect-ratio: 1200 / 630; background: var(--line); object-fit: cover; display: block; }
  aside .t { font-size: 12px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  aside .s { font-size: 11px; color: var(--muted); }
  aside .s.none { color: var(--signal); }
  main { padding: 20px 24px 96px; min-width: 0; }
  header { display: grid; grid-template-columns: 360px 1fr; gap: 20px; align-items: start; margin-bottom: 24px; }
  header img, header .empty { width: 100%; aspect-ratio: 1200 / 630; display: block; outline: 1px solid var(--line); }
  header .empty { display: grid; place-items: center; color: var(--muted); background: var(--subtle); }
  header h2 { font-size: 16px; margin: 0 0 6px; }
  header p { margin: 0 0 4px; color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
  .grid button { all: unset; cursor: pointer; display: block; }
  .grid img { width: 100%; aspect-ratio: 1200 / 630; display: block; background: var(--subtle); }
  .grid span { display: block; padding: 4px 0; font-size: 12px; color: var(--muted); }
  .grid button:hover img, .grid button:focus-visible img { outline: 2px solid var(--ink); }
  .grid .current img { outline: 3px solid var(--mark); }
  .grid .current span { color: var(--ink); }
  .grid [aria-pressed="true"] img { outline: 3px solid var(--ink); outline-offset: 3px; }
  footer { position: fixed; left: 300px; right: 0; bottom: 0; display: flex; gap: 16px; align-items: center; padding: 14px 24px;
    background: var(--ink); color: var(--paper); }
  footer[hidden] { display: none; }
  footer button { font: inherit; padding: 8px 14px; border: 0; background: var(--paper); color: var(--ink); cursor: pointer; }
  footer button:disabled { opacity: .5; cursor: wait; }
  footer .msg { flex: 1; }
  pre { white-space: pre-wrap; font-size: 12px; background: var(--subtle); padding: 12px; margin: 0 0 20px; }
</style>
<aside><h1>share images</h1><nav id="list"></nav></aside>
<main id="main"></main>
<footer id="bar" hidden><span class="msg" id="msg"></span><button id="save">save</button></footer>
<script>
  let state, slug = location.hash.slice(1), chosen = null, log = "";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const bust = () => "?v=" + Date.now();

  async function load() {
    state = await (await fetch("/api/posts")).json();
    if (!state.posts.some((p) => p.slug === slug)) slug = (state.posts.find((p) => !p.picked) ?? state.posts[0])?.slug;
    render();
  }

  function render() {
    const v = bust();
    $("list").innerHTML = state.posts.map((p) => \`
      <button data-slug="\${p.slug}" \${p.slug === slug ? "aria-current=true" : ""}>
        \${p.picked ? \`<img class="thumb" src="/current/\${p.slug}.png\${v}" alt="">\` : '<span class="thumb"></span>'}
        <span><span class="t">\${esc(p.title)}</span><span class="s \${p.picked ? "" : "none"}">\${p.picked ? "option " + p.picked : "not picked"}</span></span>
      </button>\`).join("");
    const post = state.posts.find((p) => p.slug === slug);
    if (!post) return ($("main").innerHTML = "<p>no posts</p>");
    $("main").innerHTML = \`
      \${log ? \`<pre>\${esc(log)}</pre>\` : ""}
      <header>
        \${post.picked ? \`<img src="/current/\${post.slug}.webp\${v}" alt="current share loop">\` : '<div class="empty">not picked yet</div>'}
        <div><h2>\${esc(post.title)}</h2><p>\${post.date} · \${post.slug}</p>
        <p>\${post.picked ? "current pick: option " + post.picked + " (yellow below)" : "no pick: the site uses option 1 without the loop or header video"}</p></div>
      </header>
      <div class="grid">\${Array.from({ length: state.count }, (_, i) => i + 1).map((n) => \`
        <button data-n="\${n}" class="\${n === post.picked ? "current" : ""}" aria-pressed="\${n === chosen}">
          <img src="/opt/\${post.slug}/\${n}.png" loading="lazy" alt="option \${n}">
          <span>\${n}\${n === post.picked ? " · current" : ""}</span>
        </button>\`).join("")}</div>\`;
    bar();
  }

  function bar() {
    const post = state.posts.find((p) => p.slug === slug);
    const busy = state.saving;
    $("bar").hidden = !chosen && !busy;
    $("save").disabled = !!busy;
    $("save").hidden = !chosen;
    $("msg").textContent = busy
      ? \`saving option \${busy.n} for \${busy.slug}: rendering the loop and both header videos, this takes a minute…\`
      : chosen === post?.picked ? \`option \${chosen} is already the pick; saving re-renders it\` : \`save option \${chosen} as the share image for \${post?.slug}\`;
  }

  $("list").onclick = (e) => {
    const b = e.target.closest("[data-slug]");
    if (!b) return;
    slug = b.dataset.slug; chosen = null; log = "";
    history.replaceState(null, "", "#" + slug);
    render(); scrollTo(0, 0);
  };
  $("main").onclick = (e) => {
    const b = e.target.closest("[data-n]");
    if (!b) return;
    chosen = Number(b.dataset.n) === chosen ? null : Number(b.dataset.n);
    for (const el of document.querySelectorAll(".grid [data-n]")) el.setAttribute("aria-pressed", Number(el.dataset.n) === chosen);
    bar();
  };
  $("save").onclick = async () => {
    const target = { slug, n: chosen };
    state.saving = target; bar();
    const res = await fetch("/api/pick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(target) });
    const text = await res.text();
    let out; try { out = JSON.parse(text); } catch { out = { ok: false, log: text }; }
    log = (out.ok ? "saved.\\n" : "save failed.\\n") + out.log;
    chosen = null;
    await load();
  };
  load();
</script>
</html>`;
