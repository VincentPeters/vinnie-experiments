// astro.config.mjs
import { defineConfig, envField } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import remarkBreaks from "remark-breaks";
import { unified } from "@astrojs/markdown-remark";
import { spawn } from "node:child_process";

import {
  codeBlockMetaTransformer,
  shikiSyntaxLight,
  shikiSyntaxDark,
} from "./src/lib/shiki.mjs";

export default defineConfig({
  site: "https://blog.vinnie.studio",
  output: "static",
  // Astro 7 defaults to JSX whitespace rules, which drop the single space
  // between inline elements (date · bucket, inline code in prose). Keep HTML rules.
  compressHTML: true,
  markdown: {
    // Single newline = <br>, blank line = new paragraph. Matches the
    // mental model of writing where each line break in the source is
    // intentional. Applied to .md and .mdx alike. remark plugins need the
    // unified() processor since Astro 7 made Sätteri the default.
    processor: unified({ remarkPlugins: [remarkBreaks] }),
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
    // Dev only: the share-image dashboard (scripts/og-ui.mjs) runs beside the
    // dev server on 127.0.0.1:4400. It is never part of the build.
    {
      name: "og-dashboard",
      hooks: {
        "astro:server:start": ({ logger }) => {
          const ui = spawn(process.execPath, ["scripts/og-ui.mjs", "--no-open"], { stdio: "inherit" });
          ui.on("error", (err) => logger.warn(`og dashboard did not start: ${err.message}`));
          process.on("exit", () => ui.kill());
        },
      },
    },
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
