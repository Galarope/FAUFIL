import { describe, expect, it } from 'vitest';
import { buildRun } from '../src/data/hoops';
import { baseMods } from '../src/data/notions';
import { Autopilot } from '../src/game/autopilot';
import { Boss } from '../src/game/enemies/boss';
import { World } from '../src/game/world';

const idle = { x: 0, z: 0, dive: false };
const loopAround = (x: number, z: number, r = 4) => {
  const poly = Array.from({ length: 24 }, (_, i) => ({ x: x + Math.cos(i / 24 * 6.283) * r, z: z + Math.sin(i / 24 * 6.283) * r }));
  return { poly, area: Math.PI * r * r };
};

describe('simulation', () => {
  it('la plongée protège, le saut transperce', () => {
    const w = new World(buildRun(1)[0], baseMods(), 5, 5); w.calm = true;
    for (let i = 0; i < 12; i++) w.update(1 / 60, { x: 1, z: 0, dive: true });
    expect(w.needle.mode).toBe('under');
    const m = w.addEnemy('moth', w.needle.x + 0.4, w.needle.z); m.emerge = 1;
    for (let i = 0; i < 4; i++) w.update(1 / 60, { x: 1, z: 0, dive: false });
    expect(m.dead).toBe(true);
    expect(w.needle.mode).toBe('air');
    for (let i = 0; i < 120; i++) w.update(1 / 60, idle);
    expect(w.needle.mode).toBe('over');
  });

  it('une mite finit par couper un fil laissé sans défense', () => {
    const w = new World({ ...buildRun(1)[0], tears: 0, buttons: 0 }, baseMods(), 5, 5); w.calm = true;
    let cut = 0; w.events.on('cut', () => cut++);
    w.addEnemy('moth', -12, 4);
    for (let i = 0; i < 60 * 20 && !cut; i++) w.update(1 / 60, { x: i < 100 ? 1 : 0.2, z: 0, dive: false });
    expect(cut).toBeGreaterThan(0);
  });

  it('la gardienne ne cède que plantée, et trois fois', () => {
    const w = new World(buildRun(1)[4], baseMods(), 5, 5);
    const b = w.enemies[0] as Boss; b.emerge = 1;
    w.closeLoop(loopAround(b.x, b.z)); expect(b.hits).toBe(0);
    for (let k = 1; k <= 3; k++) { b.set('stuck'); w.closeLoop(loopAround(b.x, b.z)); expect(b.hits).toBe(k); }
    w.update(1 / 60, idle);
    expect(w.state).toBe('won');
  });

  it('80 tambours joués automatiquement sans état invalide', () => {
    const tally: Record<string, { won: number; n: number; time: number; hp: number }> = {};
    for (let seed = 1; seed <= 16; seed++) for (const spec of buildRun(seed)) {
      const w = new World(spec, baseMods(), 5, 5), bot = new Autopilot();
      bot.reset();
      let t = 0;
      while (w.state === 'play' && t < 240) {
        w.update(1 / 60, bot.steer(1 / 60, w)); t += 1 / 60;
        expect(Number.isFinite(w.needle.x + w.needle.y + w.needle.z)).toBe(true);
        expect(w.enemies.length).toBeLessThan(20);
      }
      const k = `${spec.index}-${spec.objective}`, s = (tally[k] ??= { won: 0, n: 0, time: 0, hp: 0 });
      s.n++; s.time += t; if (w.state === 'won') { s.won++; } s.hp += w.needle.hp;
    }
    console.table(Object.fromEntries(Object.entries(tally).sort().map(([k, s]) => [k, { parties: s.n, gagnées: s.won, 'durée moy. (s)': Math.round(s.time / s.n), 'perles restantes': +(s.hp / s.n).toFixed(1) }])));
  }, 120000);
});
