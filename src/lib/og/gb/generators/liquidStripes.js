import { Noise2D } from '../noise.js';
import { ramp, smoothstep } from '../color.js';
import { drift } from '../motion.js';

/**
 * Hard-edged stripes pushed through a domain warp that grows stronger across
 * the canvas: calm waves on one side, boiling liquid marble on the other.
 */
export default {
  id: 'liquid-stripes',
  name: 'Liquid Stripes',
  kind: 'pixel',
  description: 'Warped hard-edged bands that melt from smooth waves into turbulence.',
  controls: [
    { key: 'frequency', label: 'Band density', min: 2, max: 40, step: 1, default: 14 },
    { key: 'wave', label: 'Wave', min: 0, max: 1.5, step: 0.01, default: 0.55 },
    { key: 'turbulence', label: 'Turbulence', min: 0, max: 1.5, step: 0.01, default: 0.75 },
    { key: 'falloff', label: 'Calm side', min: 0, max: 1, step: 0.01, default: 0.65 },
    { key: 'balance', label: 'Ink balance', min: 0.15, max: 0.85, step: 0.01, default: 0.5 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const ink = palette.rgb.length > 1 ? palette.rgb[1] : palette.rgb[0];
    const highlight = palette.rgb[palette.rgb.length - 1];
    // Both warps advect at one shared velocity — the offsets carry the same
    // frequencies these layers are sampled at below — so the stripes travel
    // as one substance instead of two layers sliding through each other.
    const [waveX, waveY] = drift(motion, 0.9, 0);
    const [turbX, turbY] = drift(motion, 2.6, 2.4);
    return {
      width,
      height,
      invH: 1 / height,
      ground: palette.rgb[0],
      ink,
      highlight,
      frequency: params.frequency,
      wave: params.wave,
      turbulence: params.turbulence,
      falloff: params.falloff,
      balance: params.balance,
      angle: rng.range(-0.35, 0.35),
      noise: new Noise2D(rng),
      warp: new Noise2D(rng),
      waveX: rng.range(-80, 80) + waveX,
      waveY: rng.range(-80, 80) + waveY,
      turbX,
      turbY,
      flip: rng.chance(0.5) ? 1 : -1,
      tint: rng.range(0, 0.35),
    };
  },

  pixel(s, x, y, out) {
    // Aspect-correct, height-normalised coordinates keep bands square.
    let u = (x - s.width * 0.5) * s.invH;
    let v = (y - s.height * 0.5) * s.invH;

    const ca = Math.cos(s.angle);
    const sa = Math.sin(s.angle);
    const ru = u * ca - v * sa;
    const rv = u * sa + v * ca;

    // Chaos ramps from one edge to the other, so the image has a calm side.
    const across = s.flip > 0 ? x / s.width : 1 - x / s.width;
    const chaos = smoothstep(s.falloff * 0.9, 1.05, across + 0.05);

    // First warp: broad, slow waves that are present everywhere.
    const w1 = s.warp.fbm(ru * 0.9 + s.waveX, rv * 0.9 + s.waveY, 3);
    const w2 = s.warp.fbm(ru * 0.9 + s.waveX + 5.2, rv * 0.9 + s.waveY - 3.1, 3);

    const amp = s.wave * 0.5;
    const chaosAmp = s.turbulence * chaos * 0.6;

    // Second warp: fine ridged turbulence that only bites on the chaotic side.
    // Skipping it where it would be invisible roughly halves the calm half's cost.
    let t1 = 0;
    let t2 = 0;
    if (chaosAmp > 0.002) {
      t1 = s.noise.turbulence(ru * 2.6 + w1 + s.turbX, rv * 2.6 + w2 + s.turbY, 5);
      t2 = s.noise.turbulence(ru * 2.6 - w2 + s.turbX, rv * 2.6 + w1 + 9.7 + s.turbY, 5);
    }
    const px = ru + w1 * amp + (t1 - 0.35) * chaosAmp;
    const py = rv + w2 * amp * 0.6 + (t2 - 0.35) * chaosAmp;

    // Fold the warped field into repeating bands and cut them hard.
    const band = px * s.frequency + py * 0.15;
    const frac = band - Math.floor(band);
    const tri = Math.abs(frac * 2 - 1);
    const edge = 0.9 / (s.frequency * 2);
    const cover = 1 - smoothstep(s.balance - edge, s.balance + edge, tri);

    // Highlights ride the crests of the turbulence for a little depth.
    const shine = s.tint * chaos * smoothstep(0.55, 0.95, t1);
    const inkColor = ramp([s.ink, s.highlight], shine);

    out[0] = s.ground[0] + (inkColor[0] - s.ground[0]) * cover;
    out[1] = s.ground[1] + (inkColor[1] - s.ground[1]) * cover;
    out[2] = s.ground[2] + (inkColor[2] - s.ground[2]) * cover;
  },
};
