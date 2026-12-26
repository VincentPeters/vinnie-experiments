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

// The share-image dashboard child, while a dev server runs (see og-dashboard below).
let ogDashboard = null;
// A dev server that exits without a clean shutdown still takes the dashboard with it.
process.on("exit", () => ogDashboard?.kill());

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
    // dev server on 127.0.0.1:4400. It is never part of the build. Off in CI and
    // with OG_DASHBOARD=0 (the Playwright dev server sets that).
    {
      name: "og-dashboard",
      hooks: {
        "astro:server:start": ({ logger }) => {
          if (process.env.CI || process.env.OG_DASHBOARD === "0") return;
          const ui = spawn(process.execPath, ["scripts/og-ui.mjs", "--no-open"], { stdio: "inherit" });
          ui.on("error", (err) => logger.warn(`og dashboard did not start: ${err.message}`));
          ogDashboard = ui;
        },
        // Also runs when Astro restarts the dev server after a config change,
        // so the dashboard never keeps serving stale code.
        "astro:server:done": () => {
          ogDashboard?.kill();
          ogDashboard = null;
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
