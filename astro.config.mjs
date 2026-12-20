// astro.config.mjs
import { defineConfig, envField } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import remarkBreaks from "remark-breaks";

import {
  codeBlockMetaTransformer,
  shikiSyntaxLight,
  shikiSyntaxDark,
} from "./src/lib/shiki.mjs";

export default defineConfig({
  site: "https://blog.vinnie.studio",
  output: "static",
  markdown: {
    // Single newline = <br>, blank line = new paragraph. Matches the
    // mental model of writing where each line break in the source is
    // intentional. Applied to .md and .mdx alike.
    remarkPlugins: [remarkBreaks],
    shikiConfig: {
      themes: {
        light: shikiSyntaxLight,
        dark: shikiSyntaxDark,
      },
      defaultColor: false,
      wrap: true,
      transformers: [codeBlockMetaTransformer],
    },
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !page.includes("/demo-test"),
    }),
  ],
  env: {
    schema: {
      CF_PAGES_BRANCH: envField.string({
        context: "server",
        access: "public",
        optional: true,
      }),
      PUBLIC_CF_WEB_ANALYTICS_TOKEN: envField.string({
        context: "client",
        access: "public",
        optional: true,
      }),
    },
  },
  build: {
    inlineStylesheets: "auto",
  },
  vite: {
    build: {
      cssMinify: "esbuild",
    },
  },
});
