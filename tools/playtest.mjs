// Tests de bout en bout dans Chrome : npm run build && npm run test:game
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const server = await preview({ preview: { port: 0 }, logLevel: 'error' }), url = server.resolvedUrls.local[0];
const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const results = []; let failed = false;
const check = (n, ok, info = '') => { results.push(`${ok ? 'ok   ' : 'ÉCHEC'} ${n}${info ? ` (${info})` : ''}`); if (!ok) failed = true; };

/** Partie entière jouée par le pilote automatique, en accéléré, en cliquant sur les vrais boutons. */
const fullRun = (seed, sturdy) => async p => {
  await p.evaluate(([seed, sturdy]) => {
    const { game, save } = faufil; save.data.tutorialDone = true; game.newRun(seed);
    window.log = { hoops: [] }; let world = null;
    window.pump = setInterval(() => {
      for (let i = 0; i < 6; i++) {
        if (game.state === 'play' && game.world !== world) { world = game.world; faufil.autopilot(); log.hoops.push(world.spec.objective); }
        if (sturdy && game.state === 'play') world.needle.hp = world.needle.maxHp;
        if (game.state === 'pick') document.querySelector('.notion')?.click();
        if (game.state === 'end') { clearInterval(pump); log.end = document.querySelector('.screen h1').textContent; log.works = document.querySelectorAll('.works canvas').length; return; }
        game.update(0.05);
      }
    }, 0);
  }, [seed, sturdy]);
  await p.waitForFunction(() => window.log.end, null, { timeout: 75000 });
  const r = await p.evaluate(() => ({ ...log, run: faufil.save.data.run, best: faufil.save.data.best }));
  const n = `partie ${seed}`;
  check(`${n} : arrive à l'écran de fin`, !!r.end, `${r.end}, ${r.hoops.join(' > ')}`);
  if (sturdy) check(`${n} : cinq tambours et cinq broderies`, r.hoops.length === 5 && r.works === 5 && r.best.wins === 1);
  check(`${n} : sauvegarde de partie effacée, record gardé`, r.run === null && r.best.score > 0, `${r.best.score} points`);
};

/** Un vrai clavier : tutoriel, pause, rechargement, reprise. */
const keyboard = async p => {
  await p.keyboard.press('Enter'); await p.waitForFunction(() => faufil.game.state === 'play');
  const tip = () => p.evaluate(() => document.querySelector('.tip').textContent);
  await p.waitForFunction(() => document.querySelector('.tip.on')); check('tutoriel : première consigne', (await tip()).includes('Dirigez'));
  const order = ['KeyD', 'KeyS', 'KeyA', 'KeyW']; let held = null, t0 = Date.now(), sawDive = false;
  for (let i = 0; Date.now() - t0 < 14000; i++) {
    const next = order[i % 4]; await p.keyboard.down(next); if (held) await p.keyboard.up(held); held = next; await p.waitForTimeout(430);
    if ((await tip()).includes('plonger')) { sawDive = true; await p.keyboard.down('Space'); await p.waitForTimeout(450); await p.keyboard.up('Space'); }
    if ((await tip()).includes('accrocs')) break;
  }
  await p.keyboard.up(held);
  check('tutoriel : boucle puis plongée réussies au clavier', sawDive && (await tip()).includes('accrocs'), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await p.evaluate(() => { const w = faufil.game.world, t = w.openTears[0]; w.closeLoop({ poly: Array.from({ length: 30 }, (_, i) => ({ x: t.x + Math.cos(i / 30 * 6.28) * 4, z: t.z + Math.sin(i / 30 * 6.28) * 4 })), area: 50 }); });
  await p.waitForFunction(() => faufil.save.data.tutorialDone, null, { timeout: 5000 }); check('tutoriel : se termine à la première reprise', true);
  await p.keyboard.press('Escape'); const a = await p.evaluate(() => faufil.game.world.time); await p.waitForTimeout(400);
  check('pause : le temps s’arrête', a === await p.evaluate(() => faufil.game.world.time) && await p.evaluate(() => faufil.game.paused));
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); check('pause : Échap reprend', !(await p.evaluate(() => faufil.game.paused)));
  await p.evaluate(() => { const w = faufil.game.world; w.state = 'won'; w.events.emit('won', null); });
  await p.waitForSelector('.notion', { timeout: 8000 });
  const offer = await p.$$eval('.notion h2', n => n.map(x => x.textContent).join());
  await p.reload(); await p.waitForFunction(() => window.faufil);
  await p.getByRole('button', { name: /Reprendre au tambour 1/ }).click(); await p.waitForSelector('.notion');
  check('rechargement : même choix de fournitures', offer === await p.$$eval('.notion h2', n => n.map(x => x.textContent).join()), offer);
  await p.keyboard.press('Enter'); await p.waitForFunction(() => faufil.game.state === 'play' && faufil.game.run.hoop === 1);
  check('reprise : tambour 2 avec la fourniture', await p.evaluate(() => faufil.game.run.notions.length === 1 && faufil.save.data.run.hoop === 1));
};

const robustness = async (p, ctx) => {
  await p.evaluate(() => localStorage.setItem('faufil.save', '{"version":1,"run":{"seed":4')); await p.reload(); await p.waitForFunction(() => window.faufil);
  check('sauvegarde corrompue : le jeu démarre', await p.evaluate(() => faufil.game.state === 'title' && faufil.save.data.run === null));
  await p.getByRole('button', { name: 'Réglages' }).click();
  await p.locator('select').nth(1).selectOption('bleu'); await p.locator('select').nth(0).selectOption('low'); await p.locator('input[type=range]').first().fill('0.3');
  await p.reload(); await p.waitForFunction(() => window.faufil);
  const s = await p.evaluate(() => faufil.save.data.settings); check('réglages conservés', s.thread === 'bleu' && s.quality === 'low' && s.master === 0.3);
  await p.mouse.move(1100, 450); await p.evaluate(() => { faufil.save.data.tutorialDone = true; faufil.game.newRun(3); }); await p.waitForTimeout(200);
  const x0 = await p.evaluate(() => faufil.game.world.needle.x); await p.mouse.down();
  const followed = await p.waitForFunction(x => faufil.game.world.needle.x > x + 3, x0, { timeout: 6000 }).then(() => true, () => false); await p.mouse.up();
  check('souris : l’aiguille suit le curseur', followed);
  const mem = await p.evaluate(() => {
    const g = faufil.game, m = faufil.stage.pipe.renderer.info.memory, out = [];
    for (let i = 0; i < 12; i++) { g.startHoop(); for (const k of ['moth', 'larva', 'scissors', 'thimble']) g.world.addEnemy(k, 5, 5); for (let j = 0; j < 5; j++) g.update(1 / 30); out.push([m.geometries, m.textures]); }
    return out;
  });
  check('mémoire graphique stable sur 12 rechargements', String(mem[1]) === String(mem[11]), `${mem[1]} puis ${mem[11]} (géométries, textures)`);
  const q = await ctx.newPage(); await q.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return String(t).startsWith('webgl') ? null : g.call(this, t, ...a); }; });
  await q.goto(url); check('sans WebGL : message clair', (await q.waitForSelector('.fatal')) && (await q.textContent('.fatal')).includes('WebGL 2'));
};

/** Mesurée seule, pour ne pas être faussée par les autres scénarios. */
const speed = async p => {
  const r = await p.evaluate(async () => {
    faufil.save.data.tutorialDone = true; faufil.game.newRun(3); faufil.game.run.hoop = 3; faufil.game.startHoop(); faufil.autopilot();
    const w = faufil.game.world, { stage, game } = faufil, gl = stage.pipe.renderer.getContext(), px = new Uint8Array(4);
    w.cloth.fillDisc(0, 0, 40); for (let i = 0; i < 9; i++) { const e = w.addEnemy('moth', i * 2 - 8, 5); e.emerge = 1; }
    await new Promise(r => setTimeout(r, 1500)); const ms = [];
    for (let i = 0; i < 240; i++) { await new Promise(requestAnimationFrame); w.needle.hp = 5; const t = performance.now(); game.update(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); }
    ms.sort((a, b) => a - b); const i = stage.pipe.renderer.info.render; return { med: ms[120], p95: ms[228], calls: i.calls, tris: i.triangles };
  });
  check('image chargée calculée en moins de 16,6 ms (95 % des cas)', r.p95 < 16.6, `médiane ${r.med.toFixed(1)} ms, 95e centile ${r.p95.toFixed(1)} ms, ${r.calls} appels de rendu, ${Math.round(r.tris / 1000)} k triangles, 1600×900`);
};

const scenario = async (name, fn) => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    await p.goto(`${url}?test`); await p.waitForFunction(() => window.faufil); await fn(p, ctx);
    check(`${name} : aucune erreur dans la console`, !errors.length, errors[0]);
  } catch (e) { check(name, false, e.message.split('\n')[0]); }
  await browser.close();
};
await Promise.all([scenario('partie complète', fullRun(1, true)), scenario('partie naturelle', fullRun(2, false)), scenario('clavier', keyboard), scenario('robustesse', robustness)]);
await scenario('performances', speed);
console.log(results.join('\n')); await server.close(); process.exit(failed ? 1 : 0);
