import type { P2 } from '../core/geometry2d';

/** Lettres du titre, en lignes brisées sur une grille 4 × 6. */
const GLYPHS: Record<string, number[][][]> = {
  F: [[[0, 6], [0, 0], [3.4, 0]], [[0, 2.8], [2.6, 2.8]]],
  A: [[[0, 6], [2, 0], [4, 6]], [[0.8, 3.9], [3.2, 3.9]]],
  U: [[[0, 0], [0, 4.2], [0.6, 5.5], [2, 6], [3.4, 5.5], [4, 4.2], [4, 0]]],
  I: [[[0, 0], [0, 6]]],
  L: [[[0, 0], [0, 6], [3.2, 6]]],
};
const WIDTH: Record<string, number> = { F: 3.4, A: 4, U: 4, I: 0, L: 3.2 };

export function titleStrokes(word: string, cx: number, cz: number, scale: number): P2[][] {
  const gap = 1.7, total = [...word].reduce((s, c) => s + WIDTH[c] + gap, -gap);
  let x = cx - (total * scale) / 2;
  const out: P2[][] = [];
  for (const ch of word) {
    for (const line of GLYPHS[ch]) out.push(line.map(([u, v]) => ({ x: x + u * scale, z: cz + (v - 3) * scale })));
    x += (WIDTH[ch] + gap) * scale;
  }
  return out;
}
