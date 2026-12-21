import { Noise2D } from '../noise.js';
import { ramp, smoothstep } from '../color.js';
import { drift } from '../motion.js';

/**
 * Flat posterised regions with heavy outlines drawn along the boundaries —
 * the poster look, where shape is carried by silhouette and line weight
 * instead of by shading.
 */
export default {
  id: 'blob-contours',
  name: 'Blob Contours',
  kind: 'pixel',
  description: 'Flat poster shapes cut from a warped field, with heavy outlines.',
  controls: [
    { key: 'scale', label: 'Shape scale', min: 0.3, max: 4, step: 0.05, default: 1.1 },
    { key: 'levels', label: 'Shape count', min: 2, max: 10, step: 1, default: 4 },
    { key: 'outline', label: 'Outline weight', min: 0, max: 1, step: 0.01, default: 0.42 },
    { key: 'warp', label: 'Warp', min: 0, max: 1.5, step: 0.01, default: 0.6 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const [driftX, driftY] = drift(motion, params.scale, 0);
    const [warpX, warpY] = drift(motion, params.scale * 1.3, 1.9);
    return {
      width,
      height,
      invH: 1 / height,
      palette: palette.rgb,
      // The outline takes the palette's strongest ink, whichever end that is.
      ink: palette.rgb[palette.rgb.length - 1],
      scale: params.scale,
      levels: Math.round(params.levels),
      outline: params.outline,
      warp: params.warp,
      field: new Noise2D(rng),
      warper: new Noise2D(rng),
      offX: rng.range(-60, 60) + driftX,
      offY: rng.range(-60, 60) + driftY,
      warpOffX: rng.range(-60, 60) + warpX,
      warpOffY: rng.range(-60, 60) + warpY,
      // Outline width is measured in field units, so it holds its apparent
      // thickness whatever the render resolution is.
      weight: (params.outline * 0.6) / Math.max(2, params.levels),
    };
  },

  pixel(s, x, y, out) {
    let u = (x - s.width * 0.5) * s.invH * s.scale;
    let v = (y - s.height * 0.5) * s.invH * s.scale;

    if (s.warp > 0) {
      const wx = s.warper.fbm(u * 1.3 + s.warpOffX, v * 1.3 + s.warpOffY, 4);
      const wy = s.warper.fbm(u * 1.3 - s.warpOffY, v * 1.3 + s.warpOffX, 4);
      u += wx * s.warp;
      v += wy * s.warp;
    }

    const h = s.field.fbm(u + s.offX, v + s.offY, 4) * 0.5 + 0.5;

    // Flat fill: the level index picks one palette stop, no interpolation.
    const band = h * s.levels;
    const level = Math.min(s.levels - 1, Math.floor(band));
    const fill = ramp(s.palette, s.levels === 1 ? 0 : level / (s.levels - 1));

    // Outline: how close this pixel sits to the boundary between two levels.
    const frac = band - level;
    const edge = Math.min(frac, 1 - frac) / s.levels;
    const line = s.outline > 0 ? 1 - smoothstep(s.weight * 0.55, s.weight, edge) : 0;

    out[0] = fill[0] + (s.ink[0] - fill[0]) * line;
    out[1] = fill[1] + (s.ink[1] - fill[1]) * line;
    out[2] = fill[2] + (s.ink[2] - fill[2]) * line;
  },
};
