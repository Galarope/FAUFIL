export const SAVE_VERSION = 1;
const KEY = 'faufil.save';

export interface Settings {
  master: number; music: number; sfx: number;
  quality: 'auto' | 'low' | 'high';
  shake: number; softFx: boolean; speed: number; thread: string;
}
export interface RunSave {
  seed: number; hoop: number; hp: number; notions: string[]; buttons: number; score: number;
  time: number; captures: number; bestLoop: number;
  /** Broderies terminées : masques 64×64 compactés, pour l'écran final. */
  works: { palette: number; seed: number; mask: string }[];
  /** Vrai si le tambour est fini et la notion pas encore choisie. */
  picking: boolean;
}
export interface SaveData {
  version: number; settings: Settings; run: RunSave | null;
  best: { score: number; hoop: number; wins: number; runs: number };
  tutorialDone: boolean;
}

export const defaultSave = (): SaveData => ({
  version: SAVE_VERSION,
  settings: { master: 0.8, music: 0.6, sfx: 0.8, quality: 'auto', shake: 1, softFx: false, speed: 1, thread: 'rouge' },
  run: null,
  best: { score: 0, hoop: 0, wins: 0, runs: 0 },
  tutorialDone: false,
});

const num = (v: unknown, d: number, a: number, b: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? v as Record<string, unknown> : {});

/** Relit des données inconnues champ par champ : une valeur abîmée reprend son défaut. */
export function sanitize(raw: unknown): SaveData {
  const d = defaultSave(), s = obj(raw);
  // Une sauvegarde d'une version future n'est pas interprétable : on repart de zéro.
  if (typeof s.version !== 'number' || s.version > SAVE_VERSION) return d;
  const o = obj(s.settings), q = o.quality;
  d.settings = {
    master: num(o.master, 0.8, 0, 1), music: num(o.music, 0.6, 0, 1), sfx: num(o.sfx, 0.8, 0, 1),
    quality: q === 'low' || q === 'high' ? q : 'auto',
    shake: num(o.shake, 1, 0, 1), softFx: o.softFx === true, speed: num(o.speed, 1, 0.7, 1),
    thread: typeof o.thread === 'string' ? o.thread : 'rouge',
  };
  const b = obj(s.best);
  d.best = { score: num(b.score, 0, 0, 1e12), hoop: num(b.hoop, 0, 0, 1e4), wins: num(b.wins, 0, 0, 1e6), runs: num(b.runs, 0, 0, 1e6) };
  d.tutorialDone = s.tutorialDone === true;
  const r = obj(s.run);
  if (typeof r.seed === 'number' && typeof r.hoop === 'number' && r.hoop >= 0 && r.hoop < 5) {
    d.run = {
      seed: r.seed, hoop: Math.floor(r.hoop), hp: num(r.hp, 1, 1, 12), buttons: num(r.buttons, 0, 0, 1e6), score: num(r.score, 0, 0, 1e12),
      time: num(r.time, 0, 0, 1e7), captures: num(r.captures, 0, 0, 1e6), bestLoop: num(r.bestLoop, 0, 0, 1e4),
      notions: Array.isArray(r.notions) ? r.notions.filter((x): x is string => typeof x === 'string') : [],
      works: Array.isArray(r.works) ? r.works.map(obj).filter(w => typeof w.mask === 'string')
        .map(w => ({ palette: num(w.palette, 0, 0, 4), seed: num(w.seed, 1, 0, 2 ** 32), mask: w.mask as string })) : [],
      picking: r.picking === true,
    };
  }
  return d;
}

export class SaveStore {
  data: SaveData;
  /** Faux si le navigateur refuse l'écriture (navigation privée, quota). */
  available = true;
  constructor() {
    let raw: unknown = null;
    try {
      const txt = localStorage.getItem(KEY);
      if (txt) raw = JSON.parse(txt);
    } catch { /* absente ou illisible : valeurs par défaut */ }
    this.data = sanitize(raw);
  }
  write() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.available = true; }
    catch { this.available = false; }
  }
  /** Efface la progression mais garde les réglages. */
  reset() {
    const settings = this.data.settings;
    this.data = { ...defaultSave(), settings };
    this.write();
  }
}
