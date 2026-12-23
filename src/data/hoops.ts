import { Rng } from '../core/rng';
import { ARENA_R } from './tuning';
import { PALETTES } from './palettes';

export type Objective = 'mend' | 'cover' | 'hunt' | 'boss';
export type EnemyKind = 'moth' | 'larva' | 'scissors' | 'thimble' | 'boss';

export interface HoopSpec {
  index: number; seed: number; objective: Objective; goal: number;
  palette: number; tears: number; buttons: number;
  /** Poids d'apparition par type d'ennemi. */
  mix: Partial<Record<EnemyKind, number>>;
  /** Nombre maximal d'ennemis simultanés et délai entre apparitions. */
  budget: number; interval: number;
}

export const RUN_LENGTH = 5;

export function buildRun(seed: number): HoopSpec[] {
  const r = new Rng(seed);
  const pals = r.shuffle(PALETTES.map((_, i) => i));
  const middle = r.shuffle<Objective>(['mend', 'cover', 'hunt']);
  const s = (index: number) => ({ index, seed: r.int(1, 2 ** 31), palette: pals[index % pals.length] });
  const mixes: HoopSpec['mix'][] = [
    { moth: 1 },
    { moth: 5, larva: 2 },
    { moth: 5, larva: 2, scissors: 1.4 },
    { moth: 4, larva: 2, scissors: 1.6, thimble: 1.4 },
  ];
  const run: HoopSpec[] = [{ ...s(0), objective: 'mend', goal: 3, tears: 3, buttons: 2, mix: mixes[0], budget: 5, interval: 4 }];
  middle.forEach((objective, i) => {
    const n = i + 1;
    run.push({
      ...s(n), objective, mix: mixes[n],
      goal: objective === 'mend' ? 3 + n : objective === 'cover' ? 30 + n * 4 : 10 + n * 5,
      tears: objective === 'mend' ? 3 + n : 2 + (n > 1 ? 1 : 0),
      buttons: r.int(2, 4), budget: 5 + n * 2, interval: 3.4 - n * 0.35,
    });
  });
  run.push({ ...s(4), objective: 'boss', goal: 3, tears: 0, buttons: 2, mix: { moth: 1 }, budget: 5, interval: 5 });
  return run;
}

export interface Spot { x: number; z: number; r: number }

/** Place accrocs et boutons en garantissant qu'on peut toujours les encercler. */
export function layoutHoop(spec: HoopSpec): { tears: Spot[]; buttons: Spot[] } {
  const r = new Rng(spec.seed ^ 0x51f15e);
  const all: Spot[] = [];
  const place = (count: number, rad: [number, number], maxR: number, gap: number) => {
    const out: Spot[] = [];
    let need = gap;
    for (let tries = 0; out.length < count && tries < 4000; tries++) {
      if (tries % 400 === 399) need *= 0.85;
      const a = r.range(0, Math.PI * 2), d = Math.sqrt(r.range(0.07, 1)) * maxR, rr = r.range(rad[0], rad[1]);
      const p = { x: Math.cos(a) * d, z: Math.sin(a) * d, r: rr };
      if (Math.hypot(p.x, p.z) < 6 + rr) continue;
      if (all.some(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r + rr + need)) continue;
      out.push(p); all.push(p);
    }
    return out;
  };
  const tears = place(spec.tears, [1.3, 2.1], ARENA_R - 6.5, 5.5);
  const buttons = place(spec.buttons, [1.5, 2.2], ARENA_R - 6, 3.4);
  return { tears, buttons };
}

export function describe(spec: HoopSpec): { title: string; goal: string } {
  switch (spec.objective) {
    case 'mend': return { title: 'Raccommoder', goal: `Encerclez les ${spec.goal} accrocs de la toile` };
    case 'cover': return { title: 'Broder', goal: `Brodez ${spec.goal} % de la toile` };
    case 'hunt': return { title: 'Chasser', goal: `Capturez ${spec.goal} insectes` };
    case 'boss': return { title: 'La Grande Cisaille', goal: 'Enlacez-la trois fois quand elle est plantée' };
  }
}
