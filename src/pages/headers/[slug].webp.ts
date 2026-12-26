import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { existsSync } from "node:fs";
import { isProduction } from "../../lib/build-context";
import { renderArtStill } from "../../lib/og/render";

// Still header art for posts without a picked header: /headers/<slug>.webp for
// the post page and /headers/<slug>-sm.webp for the homepage ribbon segment. A pick
// (pnpm og:pick) writes both into public/headers itself, so those are skipped.
export async function getStaticPaths() {
  const posts = await getCollection("posts", ({ data }) => !data.draft || !isProduction());
  return posts.flatMap((post) => {
    const slug = post.data.slug ?? post.id;
    const seed = post.data.ogSeed ?? slug;
    return [
      { params: { slug }, props: { seed, strip: false } },
      { params: { slug: `${slug}-sm` }, props: { seed, strip: true } },
    ].filter(({ params }) => !existsSync(`public/headers/${params.slug}.webp`));
  });
}

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await renderArtStill(props.seed, props.strip)), {
    headers: { "Content-Type": "image/webp" },
  });
