/**
 * Animation walks the sampling point around a circle in noise space. After
 * one full turn the field is exactly where it started, so every loop is
 * seamless no matter how many frames it has.
 *
 * The thing that decides whether motion reads as *alive* or as random
 * boiling is coherence. A noise layer sampled at `noise(p * f + offset)`
 * moves through the image at `offset / f`, so two layers given the same
 * offset but different frequencies drift at different speeds and slide
 * through each other — the pattern stops behaving like one substance and
 * starts flickering. Offsets therefore scale with each layer's own
 * frequency, which makes every layer advect at one shared velocity.
 *
 * Pure advection alone would only pan, so a small second term at twice the
 * loop rate is added on top. It still closes the loop exactly, and it lets
 * the structure deform as it travels rather than sliding rigidly.
 */

export const TAU = Math.PI * 2;

/** The still image: no movement at all. */
export const STILL = { time: 0, amount: 0 };

/**
 * How far the shared drift travels per unit of Movement, in the generator's
 * own coordinate units. Kept small on purpose: one loop is a gentle sway, so
 * the step between two baked frames stays well under a feature's width and
 * consecutive frames look like the same pattern moved rather than a new one.
 */
const FLOW = 0.16;

/** Deformation on top of the drift, as a fraction of it. */
const CHURN = 0.28;

/**
 * Offset for a noise layer.
 *
 * @param {{time: number, amount: number}} motion loop position 0-1 and strength
 * @param {number} frequency the multiplier this layer applies to the base
 *   coordinate — pass what is written at the sample site, so a lookup like
 *   `fbm(u * 2.6 + ox, ...)` passes 2.6
 * @param {number} phase offsets this layer's deformation from its neighbours
 */
export function drift(motion, frequency = 1, phase = 0) {
  if (motion.amount === 0) return [0, 0];
  const angle = motion.time * TAU;
  const flow = motion.amount * FLOW * frequency;
  const churn = flow * CHURN;
  return [
    Math.cos(angle) * flow + Math.cos(angle * 2 + phase) * churn,
    Math.sin(angle) * flow + Math.sin(angle * 2 + phase) * churn,
  ];
}

/**
 * Offset for something that is positioned rather than sampled — a Voronoi
 * site, a colour pool, a wave source. `radius` is in that thing's own
 * coordinates. The drift dominates so a group of them moves together, with
 * the phase term letting each wander a little around the shared path.
 */
export function orbit(motion, radius, phase = 0) {
  if (motion.amount === 0) return [0, 0];
  const angle = motion.time * TAU;
  const flow = motion.amount * radius;
  const wander = flow * 0.45;
  return [
    Math.cos(angle) * flow + Math.cos(angle * 2 + phase) * wander,
    Math.sin(angle) * flow + Math.sin(angle * 2 + phase) * wander,
  ];
}
