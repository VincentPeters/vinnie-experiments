import { hexToRgb } from './color.js';

/**
 * Generators treat `colors[0]` as the ground the image sits on and the rest
 * as ink, so a palette swap keeps the composition intact and only changes its
 * mood. Screen-first sets start dark; paper-first sets start on the stock.
 */
const RAW = [
  { id: 'hazard', name: 'Hazard', colors: ['#0a0a0a', '#f5e400', '#fff8a8'] },
  { id: 'monochrome', name: 'Monochrome', colors: ['#0d0d0f', '#6f7278', '#f2f2f0'] },
  { id: 'ink-gold', name: 'Ink & Gold', colors: ['#101820', '#8a6a1f', '#e8c25a', '#f7ecc9'] },
  { id: 'blueprint', name: 'Blueprint', colors: ['#071a33', '#1a54a8', '#5fa8ff', '#dcecff'] },
  { id: 'ember', name: 'Ember', colors: ['#180a08', '#8c1d10', '#e8562a', '#ffc36b'] },
  { id: 'oxide', name: 'Oxide', colors: ['#1b1410', '#6b3a1f', '#c07040', '#e9c9a8'] },
  { id: 'vapor', name: 'Vapor', colors: ['#160b2b', '#7b2bd1', '#f04ba0', '#66e6ff'] },
  { id: 'moss', name: 'Moss', colors: ['#0b1410', '#26543a', '#6ea86b', '#d6e8bf'] },
  { id: 'signal', name: 'Signal', colors: ['#f4f1e8', '#1f1c17', '#d8402a'] },
  { id: 'glacier', name: 'Glacier', colors: ['#e9f2f5', '#2b5d70', '#0d1f28', '#8fc7d6'] },

  // Paper-first sets: ground is the stock, the rest are inks. These are the
  // ones to reach for with flat inks and a screen switched on.
  { id: 'riso', name: 'Riso Bright', colors: ['#f4f0e6', '#ff4d8d', '#ffd23f', '#2bb3c0'] },
  { id: 'cobalt-press', name: 'Cobalt Press', colors: ['#e8e6e0', '#2f6bdd', '#ef5a24', '#141414'] },
  { id: 'forest-press', name: 'Forest Press', colors: ['#efe9d9', '#2f8f4e', '#ef6a1e', '#7a4bd0'] },
  { id: 'sun-press', name: 'Sun Press', colors: ['#efe7d2', '#e8452a', '#f2c12e', '#3f7fd0'] },
  { id: 'newsprint', name: 'Newsprint', colors: ['#e9e6dd', '#b8352a', '#1a1a1a'] },
];

export const palettes = RAW.map((p) => ({
  ...p,
  rgb: p.colors.map(hexToRgb),
}));

export function getPalette(id) {
  return palettes.find((p) => p.id === id) ?? palettes[0];
}
