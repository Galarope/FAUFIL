import { describe, expect, it } from 'vitest';
import { pointInPolygon, polygonArea, segmentHit } from '../src/core/geometry2d';
import { Rng } from '../src/core/rng';
import { buildRun, layoutHoop } from '../src/data/hoops';
import { baseMods, modsFrom, NOTIONS } from '../src/data/notions';
import { ARENA_R, THREAD } from '../src/data/tuning';
import { Cloth } from '../src/game/cloth';
import { Thread, type Loop } from '../src/game/thread';
import { defaultSave, sanitize, SAVE_VERSION } from '../src/save/save';

const circle = (t: Thread, r: number, turns = 1.1, cx = 0, cz = 0) => {
  const loops: Loop[] = [], n = 400;
  for (let i = 0; i <= n * turns; i++) {
    const a = (i / n) * Math.PI * 2;
    const l = t.lay(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 0, 'over');
    if (l) loops.push(l);
  }
  return loops;
};

describe('géométrie', () => {
  it('croise les segments', () => {
    expect(segmentHit({ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 1, z: -1 }, { x: 1, z: 1 })).toBeCloseTo(0.5);
    expect(segmentHit({ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 3, z: -1 }, { x: 3, z: 1 })).toBe(-1);
  });
  it('mesure et teste un carré', () => {
    const sq = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 2 }, { x: 0, z: 2 }];
    expect(polygonArea(sq)).toBe(4);
    expect(pointInPolygon(1, 1, sq)).toBe(true);
    expect(pointInPolygon(3, 1, sq)).toBe(false);
  });
});

describe('fil', () => {
  it('ferme une seule boucle pour un tour complet', () => {
    const l = circle(new Thread(), 5);
    expect(l).toHaveLength(1);
    expect(l[0].area).toBeGreaterThan(70);
    expect(l[0].area).toBeLessThan(82);
  });
  it('ne ferme rien en ligne droite ni avec une boucle plus longue que le fil', () => {
    const t = new Thread();
    for (let x = -20; x < 20; x += 0.2) expect(t.lay(x, 0, 0, 'over')).toBeNull();
    expect(circle(new Thread(), 14)).toHaveLength(0);
  });
  it('respecte la longueur maximale', () => {
    const t = new Thread();
    for (let x = 0; x < 200; x += 0.2) t.lay(x, 0, 0, 'over');
    expect(t.length).toBeLessThanOrEqual(THREAD.length);
  });
  it('se coupe et garde le côté de l’aiguille', () => {
    const t = new Thread();
    for (let x = 0; x < 20; x += 0.2) t.lay(x, 0, 0, 'over');
    expect(t.cutBySegment({ x: 10, z: -1 }, { x: 10, z: 1 }).length).toBeGreaterThan(10);
    expect(t.points[0].x).toBeGreaterThan(9.9);
  });
  it('ne se coupe pas sous la toile', () => {
    const t = new Thread();
    for (let x = 0; x < 20; x += 0.2) t.lay(x, 0, 0, 'under');
    expect(t.cutBySegment({ x: 10, z: -1 }, { x: 10, z: 1 })).toHaveLength(0);
  });
  it('utilise le bord uniquement avec Ourlet', () => {
    const arc = (hem: boolean) => {
      const t = new Thread(); t.hem = hem;
      let n = 0;
      for (let i = 0; i <= 200; i++) {
        const a = (i / 200) * Math.PI;
        if (t.lay(ARENA_R - 1 - Math.sin(a) * 8, -8 + 16 * (i / 200), 0, 'over')) n++;
      }
      return n;
    };
    expect(arc(false)).toBe(0);
    expect(arc(true)).toBe(1);
  });
});

describe('toile', () => {
  it('brode l’intérieur d’une boucle, une seule fois', () => {
    const c = new Cloth(3), [loop] = circle(new Thread(), 5);
    const got = c.fillPolygon(loop.poly, { x: 0, z: 0 });
    expect(Math.abs(got - loop.area)).toBeLessThan(3);
    expect(c.fillPolygon(loop.poly, { x: 0, z: 0 })).toBe(0);
    expect(c.isSewn(0, 0)).toBe(true);
    expect(c.isSewn(8, 0)).toBe(false);
  });
  it('se découd et garde un pourcentage exact', () => {
    const c = new Cloth(3);
    c.fillDisc(0, 0, 100);
    expect(c.coverage).toBeCloseTo(100);
    c.fillDisc(0, 0, 100, false);
    expect(c.coverage).toBe(0);
  });
  it('est plate au bord', () => expect(Math.abs(new Cloth(9).base(ARENA_R, 0))).toBeLessThan(1e-6));
});

describe('génération', () => {
  it('produit des tambours toujours jouables (500 graines)', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const run = buildRun(seed);
      expect(run).toHaveLength(5);
      expect(run[4].objective).toBe('boss');
      for (const h of run) {
        const { tears } = layoutHoop(h);
        expect(tears).toHaveLength(h.tears);
        if (h.objective === 'mend') expect(h.goal).toBe(h.tears);
        for (const t of tears) {
          expect(Math.hypot(t.x, t.z) - t.r).toBeGreaterThanOrEqual(6);
          expect(Math.hypot(t.x, t.z) + t.r + 2).toBeLessThan(ARENA_R);
          expect(2 * Math.PI * (t.r + 2)).toBeLessThan(THREAD.length * 0.6);
        }
      }
    }
  });
  it('est reproductible', () => {
    expect(buildRun(42)).toEqual(buildRun(42));
    expect(new Rng(1).next()).toBe(new Rng(1).next());
  });
});

describe('notions', () => {
  it('ont chacune un effet et un identifiant unique', () => {
    expect(new Set(NOTIONS.map(n => n.id)).size).toBe(NOTIONS.length);
    for (const n of NOTIONS) expect(modsFrom([n.id]), n.id).not.toEqual(baseMods());
  });
});

describe('sauvegarde', () => {
  it('résiste aux données abîmées', () => {
    for (const bad of [null, 3, 'x', [], {}, { version: 99 }, { version: 'a' }]) expect(sanitize(bad)).toEqual(defaultSave());
    const s = sanitize({ version: SAVE_VERSION, settings: { master: 12, music: 'fort' }, run: { seed: 'x' } });
    expect(s.settings.master).toBe(1);
    expect(s.settings.music).toBe(0.6);
    expect(s.run).toBeNull();
  });
  it('fait l’aller-retour', () => {
    const d = defaultSave();
    d.run = { seed: 5, hoop: 2, hp: 3, notions: ['ourlet'], buttons: 12, score: 900, time: 60, captures: 4, bestLoop: 2, works: [{ palette: 1, seed: 7, mask: 'ff' }], picking: true };
    expect(sanitize(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});
