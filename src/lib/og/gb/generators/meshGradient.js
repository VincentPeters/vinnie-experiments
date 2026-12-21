import { Noise2D } from '../noise.js';
import { ramp, clamp } from '../color.js';
import { drift, orbit } from '../motion.js';

/**
 * Soft overlapping colour pools. Each pool carries its own colour and a
 * Gaussian falloff, so they stay readable as distinct fields instead of
 * averaging into one flat wash.
 */
export default {
  id: 'mesh-gradient',
  name: 'Mesh Gradient',
  kind: 'pixel',
  description: 'Soft overlapping colour pools blended into a smooth wash.',
  controls: [
    { key: 'blobs', label: 'Colour pools', min: 2, max: 12, step: 1, default: 6 },
    { key: 'spread', label: 'Spread', min: 0.08, max: 0.7, step: 0.01, default: 0.28 },
    { key: 'warp', label: 'Warp', min: 0, max: 1.5, step: 0.01, default: 0.45 },
    { key: 'depth', label: 'Depth', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const aspect = width / height;
    const [warpX, warpY] = drift(motion, 1.4, 0);
    const [shadeX, shadeY] = drift(motion, 2.2, 1.6);
    const blobs = [];
    for (let i = 0; i < params.blobs; i++) {
      // Spread the tones across the ramp so every pool differs from its neighbours.
      const tone = clamp((i + rng.range(0.15, 0.85)) / params.blobs);
      const r = params.spread * rng.range(0.6, 1.4);
      const [dx, dy] = orbit(motion, 0.22, rng.range(0, Math.PI * 2));
      blobs.push({
        x: rng.range(-0.05, 1.05) * aspect + dx,
        y: rng.range(-0.05, 1.05) + dy,
        invR2: 1 / (r * r),
        color: ramp(palette.rgb, tone),
      });
    }
    return {
      width,
      height,
      aspect,
      blobs,
      ground: ramp(palette.rgb, 0.5),
      depth: params.depth,
      warp: params.warp,
      noise: new Noise2D(rng),
      offX: rng.range(-50, 50) + warpX,
      offY: rng.range(-50, 50) + warpY,
      shadeX: rng.range(-50, 50) + shadeX,
      shadeY: rng.range(-50, 50) + shadeY,
    };
  },

  pixel(s, x, y, out) {
    let u = x / s.height;
    let v = y / s.height;

    if (s.warp > 0) {
      const wx = s.noise.fbm(u * 1.4 + s.offX, v * 1.4 + s.offY, 4);
      const wy = s.noise.fbm(u * 1.4 - s.offY, v * 1.4 + s.offX, 4);
      u += wx * s.warp * 0.4;
      v += wy * s.warp * 0.4;
    }

    let r = 0;
    let g = 0;
    let b = 0;
    // A small constant weight for the ground keeps far-from-any-pool areas sane.
    let total = 0.04;
    r += s.ground[0] * 0.04;
    g += s.ground[1] * 0.04;
    b += s.ground[2] * 0.04;

    for (const blob of s.blobs) {
      const dx = u - blob.x;
      const dy = v - blob.y;
      const w = Math.exp(-(dx * dx + dy * dy) * blob.invR2);
      r += blob.color[0] * w;
      g += blob.color[1] * w;
      b += blob.color[2] * w;
      total += w;
    }

    // Gentle shading breaks up the flatness of a pure gradient.
    const shade = 1 + s.depth * 0.35 * s.noise.fbm(u * 2.2 + s.shadeX, v * 2.2 + s.shadeY, 3);

    out[0] = clamp((r / total) * shade, 0, 255);
    out[1] = clamp((g / total) * shade, 0, 255);
    out[2] = clamp((b / total) * shade, 0, 255);
  },
};
