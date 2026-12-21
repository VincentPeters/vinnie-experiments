import { Noise2D } from '../noise.js';
import { ramp, smoothstep } from '../color.js';
import { drift, orbit } from '../motion.js';

/**
 * A jittered-grid Voronoi diagram. Because sites live in grid cells, each
 * pixel only has to look at its 3x3 neighbourhood instead of every site.
 */
export default {
  id: 'voronoi-shards',
  name: 'Voronoi Shards',
  kind: 'pixel',
  description: 'Shattered cellular plates with optional edge cracks.',
  controls: [
    { key: 'cells', label: 'Cell count', min: 3, max: 60, step: 1, default: 14 },
    { key: 'jitter', label: 'Irregularity', min: 0, max: 1, step: 0.01, default: 0.85 },
    { key: 'cracks', label: 'Cracks', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'warp', label: 'Warp', min: 0, max: 1, step: 0.01, default: 0.15 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const aspect = width / height;
    const cols = Math.max(2, Math.round(params.cells * aspect));
    const rows = Math.max(2, params.cells);
    const sites = new Float32Array(cols * rows * 3); // x, y, tone
    // Sites must stay inside their own grid cell or the 3x3 lookup below
    // would miss them, so the wander radius is a fraction of a cell.
    const wander = 0.22 / Math.max(cols, rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        const [dx, dy] = orbit(motion, wander, rng.range(0, Math.PI * 2));
        sites[k] = (i + 0.5 + rng.range(-0.5, 0.5) * params.jitter) / cols + dx;
        sites[k + 1] = (j + 0.5 + rng.range(-0.5, 0.5) * params.jitter) / rows + dy;
        sites[k + 2] = rng.float();
      }
    }
    const [driftX, driftY] = drift(motion, 2.2, 0.7);
    return {
      width,
      height,
      cols,
      rows,
      sites,
      palette: palette.rgb,
      cracks: params.cracks,
      warp: params.warp,
      noise: new Noise2D(rng),
      offX: rng.range(-30, 30) + driftX,
      offY: driftY,
      // Crack width scales with cell size so it reads the same at any density.
      crackWidth: 0.1 / cols,
    };
  },

  pixel(s, x, y, out) {
    let u = x / s.width;
    let v = y / s.height;

    if (s.warp > 0) {
      u += s.noise.fbm(u * 2.2 + s.offX, v * 2.2 + s.offY, 3) * s.warp * 0.15;
      v += s.noise.fbm(u * 2.2 + s.offX + 3.7, v * 2.2 + s.offY - 5.1, 3) * s.warp * 0.15;
    }

    const ci = Math.floor(u * s.cols);
    const cj = Math.floor(v * s.rows);

    let best = Infinity;
    let second = Infinity;
    let tone = 0;

    for (let dj = -1; dj <= 1; dj++) {
      const j = cj + dj;
      if (j < 0 || j >= s.rows) continue;
      for (let di = -1; di <= 1; di++) {
        const i = ci + di;
        if (i < 0 || i >= s.cols) continue;
        const k = (j * s.cols + i) * 3;
        const dx = u - s.sites[k];
        const dy = v - s.sites[k + 1];
        const d = dx * dx + dy * dy;
        if (d < best) {
          second = best;
          best = d;
          tone = s.sites[k + 2];
        } else if (d < second) {
          second = d;
        }
      }
    }

    const c = ramp(s.palette, tone);
    // Distance between the two nearest sites approximates the cell border.
    const border = Math.sqrt(second) - Math.sqrt(best);
    const crack = s.cracks * (1 - smoothstep(s.crackWidth * 0.45, s.crackWidth, border));
    const ink = s.palette[0];

    out[0] = c[0] + (ink[0] - c[0]) * crack;
    out[1] = c[1] + (ink[1] - c[1]) * crack;
    out[2] = c[2] + (ink[2] - c[2]) * crack;
  },
};
