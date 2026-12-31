// What the show does and when. 120 beats a minute, a bar of two seconds; midnight is second 0.
import type { Stage, RGB, Star } from './fireworks';
const GOLD: RGB = [1, 0.62, 0.2],
  WARM: RGB = [1, 0.8, 0.5],
  WHITE: RGB = [1, 0.96, 0.9],
  GREEN: RGB = [0.32, 1, 0.22],
  AQUA: RGB = [0.1, 0.85, 0.8],
  BLUE: RGB = [0.16, 0.36, 1],
  VIOLET: RGB = [0.62, 0.2, 1],
  PINK: RGB = [1, 0.22, 0.58],
  RED: RGB = [1, 0.12, 0.07];
const FACE = [0, 90, 180, 270],
  EDGE = [45, 135, 225, 315],
  ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const glit: Star = { style: 1, trail: 0.8, size: 0.6 },
  willow: Star = { style: 3, trail: 1.5, life: 2.8, fall: 6, drag: 1.0, size: 0.55 };
export function SCORE(G: Stage) {
  // A. midnight: white comets from every tier at once, then rings that climb the tower
  for (const i of ALL) {
    G.crown(0, i, 40, -18 + i * 11, 44, WHITE, { ...glit, size: 0.95, life: 1.6, trail: 0.5 }, i * 4, 3.2);
    G.crown(0.02, i, 32, 25 + i * 5, 34, GOLD, { ...glit, life: 2.2 }, i * 7, 1);
  }
  G.crown(0, 9, 30, 68, 52, WHITE, { ...glit, size: 0.9 }, 0, 2);
  for (let b = 2; b < 16; b++) {
    const t = b * 0.5;
    if (b % 4 < 3) {
      for (const i of ALL) if (i % 2 === b % 2) G.fans(t + i * 0.02, i, b % 4 < 2 ? FACE : EDGE, 9, 120, 38, b < 8 ? GOLD : WARM, { ...glit, life: 1.9 }, 1.3);
    } else for (const i of ALL) G.crown(t + i * 0.06, i, 36, 34, 40, WHITE, { size: 0.55, trail: 0.4 }, b * 5, 1.5);
    if (b % 2) G.crown(t, 9, 16, 72, 46, GOLD, willow, b * 9, 1);
  }
  // B. two green spirals wind up the tower through long gold comets
  for (let q = 0; q < 128; q++) {
    const t = 8 + q / 16,
      u = (q % 32) / 32;
    for (const s of [0, 180]) {
      const tier = Math.floor(u * 8),
        az = u * 720 + s + (q >= 64 ? 90 : 0);
      for (let k = -1; k < 2; k++) G.comet(t, tier, (q >= 64 ? -1 : 1) * az + k * 7, 38 + k * 9, 30, q % 64 < 32 ? GREEN : AQUA, { life: 1.3, size: 0.85, trail: 0.35 });
      G.light(t, tier, q % 64 < 32 ? GREEN : AQUA, 0.75, 0.3);
      if (q % 3 === 0) G.puff(t + 0.3, tier, az, 38, 12);
    }
  }
  for (let b = 0; b < 16; b += 2) for (const i of ALL) G.fans(8 + b * 0.5 + i * 0.045, i, b % 4 ? EDGE : [...FACE], 11, 130, 41, WARM, { ...glit, trail: 0.95, life: 2.1, size: 0.42 }, 0.8);
  for (const t of [11.5, 15.5]) for (const i of [1, 3, 5, 7]) for (const az of EDGE) G.shell(t - 0.85 + 0.03 * i, i, az, 30, 42, 60, 24, AQUA, { style: 2, life: 1.6 }, WHITE);
  // C. the quiet part: violet petals drift down, silver pours from the rims
  for (let b = 0; b < 16; b++) {
    const t = 16 + b * 0.5;
    for (let k = 0; k < 4; k++) {
      const tier = 7 - ((b + k * 2) % 8),
        az = b * 47 + k * 90;
      G.shell(t - 0.4, tier, az, 22 + (b % 3) * 9, 44, 46, 13, b % 2 ? VIOLET : PINK, { style: 2, life: 2.6, fall: 3.2, trail: 0.12, drag: 1.3, size: 0.62 });
    }
  }
  for (const i of [7, 5, 3, 1]) G.fall(17 + (7 - i) * 0.5, 7 - (7 - i) * 0.5, i, [0.86, 0.9, 1], 110);
  // D. the drive comes back: blue and red answer each other, crossing fans, the crown fires on every beat
  for (let b = 0; b < 16; b++) {
    const t = 24 + b * 0.5,
      c = b % 2 ? RED : BLUE;
    for (const i of ALL) if (b >= 8 || (i + b) % 2 === 0) G.fans(t + (b % 2 ? i : 7 - i) * 0.03, i, b % 2 ? EDGE : FACE, 9, 125, 40, c, { size: 0.8, trail: 0.5, life: 1.7 }, 1.5);
    for (const i of ALL) if (i % 2 === b % 2) G.crown(t + 0.25, i, 20, 40, 36, WARM, { ...glit, size: 0.42 }, b * 11, 0.6);
    G.crown(t, 9, 14, 74, 50, b % 2 ? GOLD : WHITE, glit, b * 13, 1);
    if (b % 4 === 3) for (const az of [...FACE, ...EDGE]) G.shell(t - 0.85, 7 - (az % 4), az, 42, 48, 70, 27, c, {}, WARM);
  }
  // E. finale: gold all over, thicker every bar, closed by one last salvo
  for (let b = 0; b < 20; b++) {
    const t = 32 + b * 0.5;
    for (const i of ALL) {
      if (b > 13 || (i + b) % 2 === 0) G.crown(t + i * 0.03, i, 20 + b, 12 + ((b * 17 + i * 23) % 55), 42, b % 3 === 2 ? WHITE : GOLD, { ...glit, trail: 1.05, life: 2.3 }, b * 7 + i * 5, 1.3);
      if (b % 2) G.fans(t + 0.25, i, EDGE, 9, 130, 44, [PINK, AQUA, VIOLET, GREEN][(b >> 1) % 4], { size: 0.75, life: 1.6 }, 1.2);
    }
    G.crown(t, 9, 22, 70, 56, GOLD, willow, b * 9, 1.4);
    G.crown(t + 0.25, 8, 18, 58, 48, WHITE, glit, b * 9, 1);
    if (b % 2 === 0) for (let k = 0; k < 6; k++) G.shell(t - 0.6 + k * 0.05, (k * 3 + b) % 8, k * 60 + b * 21, 46, 54, 74, 30, [GOLD, RED, BLUE, VIOLET, AQUA][(b + k) % 5], k % 2 ? {} : willow, WHITE);
  }
  for (const i of ALL) {
    G.crown(42, i, 52, 20 + i * 5, 52, GOLD, { ...willow, trail: 1.9, life: 3.6, size: 0.7 }, i * 3, 3);
    G.crown(42, i, 40, 52, 44, WHITE, { ...glit, size: 0.9, life: 2.2 }, i * 5, 3);
    G.fall(42.6, 3.2, i, GOLD, 70, { life: 3 });
  }
  G.crown(42, 9, 60, 66, 66, WHITE, { ...willow, life: 3.8, trail: 1.9, size: 0.8 }, 0, 4);
}
const mix = (a: RGB, b: RGB, u: number) => a.map((v, i) => v + (b[i] - v) * u) as RGB,
  step = (a: number, b: number, v: number) => {
    const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return u * u * (3 - 2 * u);
  },
  hue = (h: number): RGB => [0, 2 / 3, 1 / 3].map((o) => 0.06 + 0.94 * Math.min(1, Math.max(0, Math.abs((((h + o) % 1) + 1) % 1 * 6 - 3) - 1))) as RGB;
/** The lamps of tier i (0 the belt, 1 to 8 the tiers, 9 the crown, 10 the spire) at second t. */
SCORE.lamps = (t: number, i: number): RGB => {
  const dim = (c: RGB, k: number) => c.map((v) => v * k) as RGB;
  if (t < 0) {
    // the last eight seconds put the tiers out one by one, from the foot up; the belt goes with the first, the crown with the last
    const off = -8.5 + Math.min(Math.max(i, 1), 8),
      calm = dim(mix([0.1, 0.55, 0.95], [0.1, 0.9, 0.62], 0.5 + 0.5 * Math.sin(t * 0.7 + i * 0.55)), 0.55);
    return dim(calm, 0.02 + 0.98 * (1 - step(off, off + 0.22, t)) + 0.9 * Math.exp(-(((t - off) / 0.1) ** 2)));
  }
  const beat = Math.exp(-(t % 0.5) * 5);
  if (t < 8) return dim([1, 0.72, 0.36], 0.28 + 0.45 * beat);
  if (t < 16) return dim([0.06, 0.85, 0.62], 0.35 + 0.5 * Math.max(0, Math.cos(t * Math.PI - i * 0.78)));
  if (t < 24) return dim(mix([0.16, 0.2, 1], [0.6, 0.16, 1], 0.5 + 0.5 * Math.sin(t * 0.9 - i * 0.5)), 0.6);
  if (t < 32) return dim(Math.floor(t * 2) % 2 === i % 2 ? [0.1, 0.3, 1] : [1, 0.12, 0.1], 0.35 + 0.4 * beat);
  if (t < 42) return dim(hue(t * 0.35 - i * 0.09), 0.35 + 0.35 * beat);
  return dim(mix([1, 0.7, 0.32], hue(t * 0.09 - i * 0.075), step(43.5, 46, t)), i > 3 && i < 8 ? 0.6 - 0.42 * step(43.5, 45, t) : 0.6);
};
