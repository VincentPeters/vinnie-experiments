import { Noise2D } from '../noise.js';
import { ramp, smoothstep } from '../color.js';
import { drift } from '../motion.js';

/** Topographic contour lines cut through a soft fractal landscape. */
export default {
  id: 'contour-bands',
  name: 'Contour Bands',
  kind: 'pixel',
  description: 'Topographic level curves over a rolling noise landscape.',
  controls: [
    { key: 'scale', label: 'Terrain scale', min: 0.4, max: 5, step: 0.05, default: 1.6 },
    { key: 'levels', label: 'Contour count', min: 3, max: 60, step: 1, default: 22 },
    { key: 'weight', label: 'Line weight', min: 0.02, max: 0.5, step: 0.01, default: 0.14 },
    { key: 'relief', label: 'Relief shading', min: 0, max: 1, step: 0.01, default: 0.45 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    // u and v already carry `scale`, so that is this layer's frequency.
    const [driftX, driftY] = drift(motion, params.scale, 0);
    return {
      width,
      height,
      invH: 1 / height,
      palette: palette.rgb,
      scale: params.scale,
      levels: params.levels,
      weight: params.weight,
      relief: params.relief,
      noise: new Noise2D(rng),
      offX: rng.range(-60, 60) + driftX,
      offY: rng.range(-60, 60) + driftY,
      octaves: rng.int(4, 6),
    };
  },

  pixel(s, x, y, out) {
    const u = (x - s.width * 0.5) * s.invH * s.scale + s.offX;
    const v = (y - s.height * 0.5) * s.invH * s.scale + s.offY;

    const h = s.noise.fbm(u, v, s.octaves) * 0.5 + 0.5;

    const band = h * s.levels;
    const frac = band - Math.floor(band);
    const tri = Math.abs(frac * 2 - 1);
    const line = 1 - smoothstep(s.weight * 0.6, s.weight, tri);

    // Shade the terrain itself so the lines sit on something.
    const base = ramp(s.palette, h * (0.35 + s.relief * 0.65));
    const ink = s.palette[s.palette.length - 1];

    out[0] = base[0] + (ink[0] - base[0]) * line;
    out[1] = base[1] + (ink[1] - base[1]) * line;
    out[2] = base[2] + (ink[2] - base[2]) * line;
  },
};
