import { Noise2D } from '../noise.js';
import { ramp, clamp } from '../color.js';
import { drift, orbit } from '../motion.js';

/** Overlapping ripple sources beating against each other into moiré. */
export default {
  id: 'interference',
  name: 'Interference',
  kind: 'pixel',
  description: 'Concentric wave sources beating into moiré patterns.',
  controls: [
    { key: 'sources', label: 'Sources', min: 2, max: 9, step: 1, default: 3 },
    { key: 'frequency', label: 'Ripple density', min: 4, max: 140, step: 1, default: 72 },
    { key: 'posterize', label: 'Posterise', min: 0, max: 12, step: 1, default: 5 },
    { key: 'drift', label: 'Warp', min: 0, max: 1, step: 0.01, default: 0.12 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const sources = [];
    for (let i = 0; i < params.sources; i++) {
      // Each source circles its own little orbit, so the beat pattern between
      // them shifts continuously instead of the whole field sliding.
      const [dx, dy] = orbit(motion, 0.12, rng.range(0, Math.PI * 2));
      sources.push({
        x: rng.range(-0.2, 1.2) + dx,
        y: rng.range(-0.2, 1.2) + dy,
        weight: rng.range(0.6, 1.4),
        phase: rng.range(0, Math.PI * 2),
      });
    }
    const [driftX, driftY] = drift(motion, 1.1, 1.3);
    return {
      width,
      height,
      invH: 1 / height,
      aspect: width / height,
      palette: palette.rgb,
      sources,
      frequency: params.frequency,
      posterize: params.posterize,
      drift: params.drift,
      noise: new Noise2D(rng),
      offX: rng.range(-40, 40) + driftX,
      offY: driftY,
    };
  },

  pixel(s, x, y, out) {
    let u = x / s.height;
    let v = y / s.height;

    if (s.drift > 0) {
      const wx = s.noise.fbm(u * 1.1 + s.offX, v * 1.1 + s.offY, 3);
      const wy = s.noise.fbm(u * 1.1 + s.offX + 4.3, v * 1.1 + s.offY - 2.7, 3);
      u += wx * s.drift * 0.5;
      v += wy * s.drift * 0.5;
    }

    let sum = 0;
    let weight = 0;
    for (const src of s.sources) {
      const dx = u - src.x * s.aspect;
      const dy = v - src.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      sum += Math.sin(d * s.frequency + src.phase) * src.weight;
      weight += src.weight;
    }

    // Normalising by sqrt(n) instead of n keeps the beats punchy as sources
    // are added, rather than averaging them into mush.
    let t = clamp(sum / (weight / Math.sqrt(s.sources.length)) * 0.5 + 0.5);
    if (s.posterize > 0) {
      t = Math.round(t * s.posterize) / s.posterize;
    }

    const c = ramp(s.palette, t);
    out[0] = c[0];
    out[1] = c[1];
    out[2] = c[2];
  },
};
