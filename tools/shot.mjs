// Captures d'écran de contrôle, scènes en parallèle : node tools/shot.mjs [scène…]
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
const out = '.captures'; mkdirSync(out, { recursive: true });
const start = (p, seed, hoop, notions = []) => p.evaluate(([seed, hoop, notions]) => {
  const { save, game } = faufil; save.data.tutorialDone = true; game.newRun(seed);
  Object.assign(game.run, { hoop, notions }); game.startHoop();
}, [seed, hoop, notions]);
const steps = (p, n, drive = '') => p.evaluate(([n, drive]) => { const w = faufil.game.world, f = new Function('w', drive || 'return {x:1,z:0,dive:false}'); for (let i = 0; i < n; i++) w.update(1 / 60, f(w)); }, [n, drive]);
const scenes = {
  titre: async (p, s) => { await p.waitForTimeout(6000); await s(); },
  tuto: async (p, s) => { await p.keyboard.press('Enter'); await p.waitForTimeout(4600); await s(); },
  pivoine: async (p, s) => { await start(p, 7, 0); await p.evaluate(() => faufil.autopilot()); await p.waitForTimeout(13000); await s(); },
  bestiaire: async (p, s) => {
    await start(p, 3, 3); await p.evaluate(() => { const w = faufil.game.world; w.calm = true; w.closeLoop({ poly: Array.from({ length: 40 }, (_, i) => ({ x: Math.cos(i / 40 * 6.28) * 7 - 3, z: Math.sin(i / 40 * 6.28) * 5 + 3 })), area: 100 });
      for (const [k, x, z] of [['moth', -8, -3], ['larva', -5, 4], ['scissors', 7, -3], ['thimble', 6, 5]]) { const e = w.addEnemy(k, x, z); e.emerge = 1; e.set('idle'); } });
    await p.waitForTimeout(2300); await s('a'); await p.waitForTimeout(900); await s('b'); await p.waitForTimeout(900); await s('c');
  },
  plongee: async (p, s) => { await start(p, 5, 0); await p.keyboard.down('KeyD'); await p.waitForTimeout(3300); await p.keyboard.down('Space'); await p.waitForTimeout(480); await s('a'); await p.keyboard.up('Space'); await p.waitForTimeout(230); await s('b'); },
  gardienne: async (p, s) => { await start(p, 9, 4); await p.evaluate(() => faufil.autopilot()); await p.waitForTimeout(6500); await s('a'); await p.waitForTimeout(1200); await s('b'); await p.waitForTimeout(6000); await s('c'); await p.evaluate(() => { const b = faufil.game.world.enemies.find(e => e.kind === 'boss'); if (b) { b.hits = 2; b.set('stuck'); } }); await p.waitForTimeout(500); await s('d'); },
  choix: async (p, s) => { await start(p, 7, 1, ['bobine']); await p.evaluate(() => { faufil.game.run.buttons = 30; const w = faufil.game.world; w.needle.hp = 3; w.state = 'won'; w.events.emit('won', null); }); await p.waitForTimeout(2600); await s('floraison'); await p.waitForTimeout(2200); await s('cartes'); },
  fin: async (p, s) => { await start(p, 7, 4); await p.evaluate(() => { const g = faufil.game; g.world.closeLoop({ poly: Array.from({ length: 40 }, (_, i) => ({ x: Math.cos(i / 40 * 6.28) * 12, z: Math.sin(i / 40 * 6.28) * 8 })), area: 300 }); const m = g.world.cloth.thumbnail(); g.run.works = [0, 1, 2, 3].map(i => ({ palette: i, seed: 1, mask: m })); g.world.needle.invuln = 0; g.world.needle.hp = 1; g.world.hurt('touch'); }); await p.waitForTimeout(4200); await s(); },
  pause: async (p, s) => { await start(p, 7, 0); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await s('a'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); await s('b'); },
  etroit: async (p, s) => { await p.setViewportSize({ width: 430, height: 850 }); await p.waitForTimeout(2500); await s('titre'); await start(p, 7, 1); await p.waitForTimeout(3800); await s('jeu'); },
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes);
const server = await preview({ preview: { port: 0 }, logLevel: 'error' }), url = server.resolvedUrls.local[0];
const queue = [...names];
// Trois navigateurs à la fois : rapide sans saturer la carte graphique.
await Promise.all([0, 1, 2].map(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (let n; (n = queue.shift());) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), page = await ctx.newPage();
    page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(n, `[${m.type()}]`, m.text().slice(0, 600)); });
    page.on('pageerror', e => console.log(n, '[exception]', e.message));
    try { await page.goto(`${url}?test`); await page.waitForFunction(() => window.faufil); await scenes[n](page, (k = '') => page.screenshot({ path: `${out}/${n}${k && '-' + k}.png` })); console.log('ok', n); }
    catch (e) { console.log('ÉCHEC', n, e.message); process.exitCode = 1; }
    await ctx.close();
  }
  await browser.close();
}));
await server.close(); process.exit();
