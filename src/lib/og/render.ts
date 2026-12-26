// Share-image renderer: every post's generative art printed in the same paper
// mat, with the title set in the deep bottom margin. The mat is the series; the
// art is the issue. The generators in ./gb are copied verbatim from the
// (private) VincentPeters/generated-backgrounds repo — pixel generators only,
// since those need no canvas. The seed is the slug (or slug:n from og:pick), so
// a post's image never changes unless its seed does.
import sharp, { type OverlayOptions } from "sharp";
import { resolve } from "node:path";
// gb/ is vendored verbatim from VincentPeters/generated-backgrounds (the pixel
// generators only). Fix bugs there first, then copy the files over.
import { Rng } from "./gb/rng.js";
import { palettes } from "./gb/palettes.js";
import { STILL } from "./gb/motion.js";
import liquidStripes from "./gb/generators/liquidStripes.js";
import contourBands from "./gb/generators/contourBands.js";
import interference from "./gb/generators/interference.js";
import meshGradient from "./gb/generators/meshGradient.js";
import blobContours from "./gb/generators/blobContours.js";
import voronoiShards from "./gb/generators/voronoiShards.js";

const GENERATORS = [liquidStripes, contourBands, interference, meshGradient, blobContours, voronoiShards];
const W = 1200;
const H = 630;
// The mat: an even border on three sides, a deep margin below for the title.
const MAT = 28;
export const ART_W = W - MAT * 2;
export const ART_H = 404;
// Homepage ribbon segment: a portrait slice from the centre of the art window,
// kept at full resolution (404px tall covers a ~117px segment at 3x).
export const STRIP_W = 202;
export const STRIP_LEFT = Math.round((ART_W - STRIP_W) / 2);
const MARGIN_TOP = MAT + ART_H;
const MARGIN_H = H - MARGIN_TOP;
// Site paper and ink (DESIGN.md), as sRGB hex for sharp and Pango.
const PAPER = "#fcf8f0";
const INK = "#0b1c2c";
const SS = 2; // supersampling per axis
// Loop: frame i samples time i/FRAMES, so the frame after the last is frame 0 again.
export const FRAMES = 72;
export const FRAME_MS = 83; // ~12 fps, a 6 s loop
const MOVEMENT = 0.35; // generated-backgrounds' default
// Resolved from the project root: after bundling, import.meta.url no longer sits next to the font.
const FONT = resolve("src/lib/og/Switzer-700.ttf");

function background(seed: string, motion: { time: number; amount: number } = STILL): Buffer {
  const rng = new Rng(seed);
  // meshGradient's soft output reads as a blur, not a print. Re-roll past it
  // rather than dropping it from the list, so every other seed keeps its art.
  let generator = rng.pick(GENERATORS);
  while (generator === meshGradient) generator = rng.pick(GENERATORS);
  const palette = rng.pick(palettes);
  const params = Object.fromEntries(generator.controls.map((c: any) => [c.key, c.default]));
  const state = generator.setup({ width: ART_W * SS, height: ART_H * SS, rng, params, palette, motion });

  const data = Buffer.alloc(ART_W * ART_H * 3);
  const out = [0, 0, 0];
  for (let y = 0; y < ART_H; y++) {
    for (let x = 0; x < ART_W; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          generator.pixel(state, x * SS + sx, y * SS + sy, out);
          r += out[0]; g += out[1]; b += out[2];
        }
      }
      const i = (y * ART_W + x) * 3;
      data[i] = r / (SS * SS);
      data[i + 1] = g / (SS * SS);
      data[i + 2] = b / (SS * SS);
    }
  }
  return data;
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Tie one-letter words ("I", "a") to the next word so balancing never strands them at a line end.
const tieShortWords = (s: string) => s.replace(/(^|\s)(\S)\s+(?=\S)/g, "$1$2\u00a0");

const setTitle = (title: string, size: number, width: number) =>
  sharp({
    text: {
      text: `<span foreground="${INK}" letter_spacing="${Math.round(size * -0.02 * 1024)}" line_height="1.04">${escape(tieShortWords(title))}</span>`,
      font: `Switzer Bold ${size}`,
      fontfile: FONT,
      width,
      wrap: "word",
      rgba: true,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });

/**
 * The title, at the largest size that fits two lines, then narrowed to the
 * smallest width that keeps the same line count, so the lines come out even
 * (no one-word last line). Placed flush left in the margin, centred vertically.
 */
async function titleLayer(title: string): Promise<OverlayOptions> {
  // Line count from rendered height: one line of "Hg", plus one step per extra line.
  let size = 66;
  let lines = 0;
  let lineCount = (_h: number) => 0;
  for (size of [66, 58, 50, 42]) {
    const one = (await setTitle("Hg", size, ART_W)).info.height;
    const step = (await setTitle("Hg Hg", size, 1)).info.height - one;
    lineCount = (h) => 1 + Math.round((h - one) / step);
    lines = lineCount((await setTitle(title, size, ART_W)).info.height);
    if (lines <= 2) break;
  }
  let lo = 200;
  let hi = ART_W;
  while (hi - lo > 8) {
    const mid = Math.round((lo + hi) / 2);
    const h = (await setTitle(title, size, mid)).info.height;
    if (lineCount(h) > lines) lo = mid;
    else hi = mid;
  }
  const text = await setTitle(title, size, hi);
  return {
    input: text.data,
    left: MAT,
    top: MARGIN_TOP + Math.max(0, Math.round((MARGIN_H - text.info.height) / 2)),
  };
}

// A faint ink keyline on the window edge, so the print still reads against the
// mat when a palette's lightest tone is close to the paper.
const KEYLINE = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${ART_W}" height="${ART_H}"><rect x="0.5" y="0.5" width="${ART_W - 1}" height="${ART_H - 1}" fill="none" stroke="${INK}" stroke-opacity="0.22"/></svg>`,
);

const frame = (art: Buffer, titleImg: OverlayOptions) =>
  sharp({ create: { width: W, height: H, channels: 3, background: PAPER } }).composite([
    { input: art, raw: { width: ART_W, height: ART_H, channels: 3 }, left: MAT, top: MAT },
    { input: KEYLINE, left: MAT, top: MAT },
    titleImg,
  ]);

export async function renderShareImage(slug: string, title: string): Promise<Buffer> {
  return frame(background(slug), await titleLayer(title)).png().toBuffer();
}

/** The art window alone, still: the post header, or with strip the homepage ribbon segment, for a post with no pick. */
export async function renderArtStill(seed: string, strip = false): Promise<Buffer> {
  const img = sharp(background(seed), { raw: { width: ART_W, height: ART_H, channels: 3 } });
  if (strip) img.extract({ left: STRIP_LEFT, top: 0, width: STRIP_W, height: ART_H });
  return img
    .webp({ quality: 85 })
    .toBuffer();
}

/**
 * The same print as an endlessly looping animated WebP: only the art moves.
 * Also hands back the raw art frames (ART_W x ART_H, RGB), so the post header
 * video comes from the same render pass.
 */
export async function renderShareLoop(
  slug: string,
  title: string,
  onFrame: (i: number, total: number) => void = () => {},
): Promise<{ webp: Buffer; art: Buffer[] }> {
  const layers = await titleLayer(title);
  const art: Buffer[] = [];
  const frames: Buffer[] = [];
  for (let i = 0; i < FRAMES; i++) {
    const pixels = background(slug, { time: i / FRAMES, amount: MOVEMENT });
    art.push(pixels);
    frames.push(await frame(pixels, layers).png().toBuffer());
    onFrame(i + 1, FRAMES);
  }
  const webp = await sharp(frames, { join: { animated: true } })
    .webp({ loop: 0, delay: FRAME_MS, quality: 80 })
    .toBuffer();
  return { webp, art };
}
