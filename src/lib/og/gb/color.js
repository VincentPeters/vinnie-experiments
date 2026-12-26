/** Colour helpers shared by every generator. Colours are [r, g, b] 0-255. */

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Sample a list of colours as a continuous ramp.
 * `t` is clamped to [0, 1]; stops are spaced evenly.
 */
export function ramp(colors, t) {
  if (colors.length === 1) return colors[0];
  const p = clamp(t) * (colors.length - 1);
  const i = Math.min(Math.floor(p), colors.length - 2);
  return mix(colors[i], colors[i + 1], p - i);
}

/** Perceived luminance, 0-255. Used to keep UI text readable on any palette. */
export function luminance([r, g, b]) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
