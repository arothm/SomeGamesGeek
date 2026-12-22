/* The rose window's plan, shared by the 3D window (scenes.ts) and the flat one shown without WebGL (ui.tsx).
   Radii are parts of the window's own radius. 8 + 16 + 32 seats = the 56 civs. */
export interface WindowCiv { id: string; name: string; emblem: string }

export const CENTER = 0.235;
/** `seat` is a medallion's diameter, `turn` how fast and which way the wreath goes round. */
export const RINGS = [
  { n: 8, in: 0.235, out: 0.525, at: 0.382, seat: 0.252, turn: 1 },
  { n: 16, in: 0.525, out: 0.775, at: 0.651, seat: 0.222, turn: -0.62 },
  { n: 32, in: 0.775, out: 0.965, at: 0.871, seat: 0.158, turn: 0.4 },
];
/** A shield fills this much of its medallion. */
export const SIZE = 0.9;

export function seatOf(i: number) {
  let k = 0, j = i;
  while (k < RINGS.length - 1 && j >= RINGS[k].n) j -= RINGS[k++].n;
  const r = RINGS[k];
  return { ring: k, at: r.at, seat: r.seat, angle: (j / r.n) * Math.PI * 2 };
}
