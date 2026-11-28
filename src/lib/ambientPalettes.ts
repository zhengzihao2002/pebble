/**
 * Ready-made and generated colour sets for the living background, so nobody
 * has to pick six colours by hand.
 *
 * Settings still store six optional hex colours (ambientSettings.colours);
 * nothing here adds a field. A "preset" or a "harmony" just fills that list,
 * and the studio works out which one is showing by comparing the list.
 */
import { AMBIENT_MAX_BALLS } from './ambientSettings';

export const AMBIENT_PRESET_IDS = ['aurora', 'goldenHour', 'deepTide', 'mossMist', 'velvetDusk', 'cottonSky', 'quietHarbor'] as const;
export type AmbientPresetId = typeof AMBIENT_PRESET_IDS[number];

export interface AmbientPreset {
  /** How many lights this look uses: part of the look, not left to chance. */
  count: number;
  /** Six colours, in ball order; only the first `count` are shown. */
  colours: readonly string[];
}

/** Names and one-line descriptions live in the dictionary (ambientBackground.presets). */
export const AMBIENT_PRESETS: Record<AmbientPresetId, AmbientPreset> = {
  aurora: { count: 4, colours: ['#3fb68b', '#4f8fe0', '#8a6fe0', '#36c2c9', '#6fd18a', '#5b7be0'] },
  goldenHour: { count: 3, colours: ['#f2884b', '#e8556d', '#f2b84b', '#c04d9a', '#f06a5f', '#f5a25d'] },
  deepTide: { count: 4, colours: ['#2f8fd8', '#26b7c9', '#3f6fd8', '#5ad0d6', '#2a62b5', '#7fb5ef'] },
  mossMist: { count: 3, colours: ['#3f9a62', '#7ab648', '#2f7f6f', '#a3c85a', '#4d8f4a', '#66b896'] },
  velvetDusk: { count: 5, colours: ['#b8478f', '#8a4fd0', '#e0568f', '#6a5acd', '#d070c0', '#a04080'] },
  cottonSky: { count: 6, colours: ['#ff8fb1', '#8fd0ff', '#ffd98f', '#b49bff', '#8fffcf', '#ffb38f'] },
  quietHarbor: { count: 2, colours: ['#6b7a99', '#8fa0bf', '#55657f', '#a6b4cc', '#7a8aa6', '#94a3bd'] },
};

export const AMBIENT_HARMONIES = ['analogous', 'complementary', 'triad'] as const;
export type AmbientHarmony = typeof AMBIENT_HARMONIES[number];

const HEX = /^#[0-9a-f]{6}$/i;

export function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((hue / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x]
    : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Six harmonious colours built from one the user likes. The first is the
 * colour itself. The rest are neighbours or partners on the colour wheel
 * with small, deliberate shifts in lightness and saturation, so the pools of
 * light are distinguishable but never clash. A grey or near-grey base stays
 * calm (low saturation) instead of inventing colour.
 */
export function harmonyColours(base: string, harmony: AmbientHarmony): string[] {
  if (!HEX.test(base)) return [...AMBIENT_PRESETS.aurora.colours];
  const [h, s, l] = hexToHsl(base.toLowerCase());
  // Keep every light readable as a soft pool: not near-black, not near-white.
  const light = clamp(l, 0.38, 0.68), sat = s < 0.08 ? s : clamp(s, 0.35, 0.85);
  const offsets = harmony === 'analogous' ? [0, 28, -28, 56, -56, 14]
    : harmony === 'complementary' ? [0, 180, 18, 198, -18, 162]
    : [0, 120, 240, 20, 140, 260];
  const shifts: [number, number][] = [[0, 0], [0.04, -0.05], [-0.04, 0.03], [0.06, -0.08], [-0.06, 0.05], [0.02, -0.02]];
  return offsets.slice(0, AMBIENT_MAX_BALLS).map((offset, i) => {
    const [dl, ds] = shifts[i];
    return hslToHex(h + offset, s < 0.08 ? sat : clamp(sat + ds, 0.3, 0.9), clamp(light + dl, 0.34, 0.72));
  });
}

/** A fresh random base, vivid enough to build a good set from. */
export function randomBase(random: () => number = Math.random): string {
  return hslToHex(random() * 360, 0.5 + random() * 0.3, 0.5 + random() * 0.1);
}

const same = (a: readonly (string | null)[], b: readonly string[]) =>
  b.every((colour, i) => (a[i] ?? '').toLowerCase() === colour.toLowerCase());

/** Which preset the stored count and colours are exactly, if any. */
export function matchingPreset(count: number, colours: readonly (string | null)[]): AmbientPresetId | null {
  return AMBIENT_PRESET_IDS.find(id => AMBIENT_PRESETS[id].count === count && same(colours, AMBIENT_PRESETS[id].colours)) ?? null;
}
