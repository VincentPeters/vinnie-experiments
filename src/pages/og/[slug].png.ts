import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { isProduction } from "../../lib/build-context";
import { renderShareImage } from "../../lib/og/render";

export async function getStaticPaths() {
  const posts = await getCollection("posts", ({ data }) => !data.draft || !isProduction());
  return posts.map((post) => ({
    params: { slug: post.data.slug ?? post.id },
    props: { title: post.data.title },
  }));
}

export const GET: APIRoute = async ({ params, props }) =>
  new Response(new Uint8Array(await renderShareImage(params.slug!, props.title)), {
    headers: { "Content-Type": "image/png" },
  });
