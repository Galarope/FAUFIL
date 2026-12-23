import type { Audio } from '../audio/audio';
import { clamp } from '../core/math';
import type { Input } from '../core/input';
import { Rng } from '../core/rng';
import { buildRun, RUN_LENGTH, type EnemyKind, type HoopSpec } from '../data/hoops';
import { baseMods, modsFrom, NOTIONS, type Notion } from '../data/notions';
import { NEEDLE, SHOP } from '../data/tuning';
import type { Stage } from '../render/stage';
import type { RunSave, SaveStore } from '../save/save';
import type { Hud } from '../ui/hud';
import type { Screens } from '../ui/screens';
import { Autopilot } from './autopilot';
import { Tutorial } from './tutorial';
import { World } from './world';

const TIPS: Partial<Record<EnemyKind, string>> = {
  moth: 'Les mites rongent votre fil. Encerclez-les, ou jaillissez juste dessous.',
  larva: 'Les larves défont la broderie. Ne les touchez pas : encerclez-les.',
  scissors: 'Les ciseaux annoncent leur charge à la craie. Plongez, puis encerclez-les quand ils sont plantés.',
  thimble: 'Le dé frappe la toile. Bondissez par-dessus l’onde.',
};

/** Chef d'orchestre : enchaîne titre, tambours, choix et fin ; relie la simulation au reste. */
export class Game {
  world!: World;
  state: 'title' | 'play' | 'won' | 'pick' | 'lost' | 'end' = 'title';
  paused = false;
  run: RunSave | null = null;
  /** Prend la main sur les commandes (écran-titre et tests). */
  bot: Autopilot | null = null;
  private specs: HoopSpec[] = []; private tutorial: Tutorial | null = null;
  private timer = 0; private freeze = 0; private slow = 0; private busy = false; private stitchAt = 0; private rerolls = 0;
  private readonly seen = new Set<EnemyKind>();

  constructor(private readonly stage: Stage, private readonly input: Input, private readonly hud: Hud, private readonly ui: Screens, private readonly audio: Audio, private readonly save: SaveStore) {
    this.applySettings();
    input.onMenu = a => { if (!this.busy) this.ui.nav(a); };
    input.onPause = () => { if (this.busy) return; if (this.ui.open) this.ui.nav('back'); else if (this.state === 'play') this.pause(); };
    addEventListener('blur', () => { if (this.state === 'play' && !this.paused && !this.bot && !this.busy) this.pause(); });
    this.enterTitle();
  }

  private applySettings() { const s = this.save.data.settings; this.stage.applySettings(s); this.audio.setVolumes(s); }

  // ——— Écrans ———

  private enterTitle() {
    this.state = 'title'; this.paused = false; this.hud.show(false); this.hud.tip(null);
    const spec: HoopSpec = { index: 0, seed: 20, objective: 'cover', goal: 999, palette: 0, tears: 0, buttons: 0, mix: {}, budget: 0, interval: 99 };
    this.world = new World(spec, baseMods(), 5, 5); this.world.calm = true; this.bot = new Autopilot(true); this.bot.reset();
    this.stage.load(this.world, 'title'); this.audio.intensity = 0; this.audio.key = 0;
    this.wire(this.world, true); this.showTitle();
  }
  private showTitle() {
    this.ui.title(this.save.data, {
      play: () => {
        const go = () => void this.ui.wipe(() => this.newRun());
        if (this.save.data.run) this.ui.confirm('Nouvelle partie ?', 'Votre partie en cours sera remplacée.', 'Recommencer', go, () => this.showTitle()); else go();
      },
      resume: () => void this.ui.wipe(() => this.resumeRun()), settings: () => this.showSettings(() => this.showTitle()),
    });
  }
  private showSettings(back: () => void) {
    this.ui.settings(this.save.data.settings, this.save.available, {
      change: () => { this.applySettings(); this.save.write(); }, back,
      reset: () => this.ui.confirm('Tout effacer ?', 'La partie en cours, les records et le tutoriel seront perdus. Les réglages sont gardés.', 'Effacer',
        () => { this.save.reset(); this.run = null; if (this.state === 'title') this.showTitle(); else void this.ui.wipe(() => this.enterTitle()); }, () => this.showSettings(back)),
    });
  }
  pause() {
    this.paused = true; this.input.release(); this.audio.muffle(true);
    const resume = () => { this.ui.close(); this.paused = false; this.input.waitRelease(); this.audio.muffle(false); };
    const show = () => this.ui.pause({ resume, settings: () => this.showSettings(show), quit: () => void this.ui.wipe(() => { this.audio.muffle(false); this.enterTitle(); }) });
    show();
  }

  // ——— Partie ———

  newRun(seed = Rng.randomSeed()) {
    this.run = { seed, hoop: 0, hp: NEEDLE.hp, notions: [], buttons: 0, score: 0, time: 0, captures: 0, bestLoop: 0, works: [], picking: false };
    this.save.data.best.runs++; this.persist(); this.seen.clear();
    this.specs = buildRun(seed); this.startHoop();
  }
  private resumeRun() {
    const r = this.save.data.run; if (!r) { this.newRun(); return; }
    this.run = structuredClone(r); this.specs = buildRun(r.seed);
    this.startHoop();
    if (r.picking) { this.ui.close(); this.rerolls = 0; this.world.calm = true; this.state = 'pick'; this.showPick(); }
  }
  private persist() { this.save.data.run = this.run ? structuredClone(this.run) : null; this.save.write(); }
  private get mods() { return modsFrom(this.run!.notions); }
  private get maxHp() { return NEEDLE.hp + this.mods.maxHp; }

  startHoop() {
    const r = this.run!, spec = this.specs[r.hoop];
    this.ui.close(); this.bot = null; this.paused = false; this.state = 'play'; this.input.release(); this.input.waitRelease();
    const w = this.world = new World(spec, this.mods, r.hp, this.maxHp);
    this.stage.load(w, 'play'); this.stage.rig.snap(0, 4);
    this.audio.key = this.stage.palette.key; this.audio.newPattern(spec.seed); this.audio.muffle(false);
    this.wire(w, false); this.hud.begin(r.notions, r.score); this.hud.tip(null); this.hud.show(true); this.hud.card(w, RUN_LENGTH);
    this.tutorial = r.hoop === 0 && !this.save.data.tutorialDone ? new Tutorial(w, this.hud, this.input, () => { this.save.data.tutorialDone = true; this.save.write(); }) : null;
    if (spec.objective === 'boss') this.audio.play('boss');
  }

  /** Branche son, particules et textes sur les événements du monde. */
  private wire(w: World, quiet: boolean) {
    const { lint, stitches, rig } = this.stage, A = this.audio, H = this.hud, soft = () => this.save.data.settings.softFx;
    const y = (x: number, z: number) => w.cloth.height(x, z), at = (x: number, z: number, up = 1.5) => this.stage.project(x, y(x, z) + up, z);
    const snd = (n: Parameters<Audio['play']>[0], k?: number) => { if (!quiet) A.play(n, k); };
    const red = () => this.stage.threadColor;
    w.events
      .on('dive', p => { snd('dive'); lint.burst(p.x, y(p.x, p.z), p.z, 7, '#c3cad2', 4, 4); })
      .on('leap', p => { snd('leap', p.power); lint.burst(p.x, y(p.x, p.z), p.z, 9 + p.power * 9, '#c3cad2', 5, 8); })
      .on('land', p => { snd('land', p.force); if (p.force > 0.5) { lint.burst(p.x, y(p.x, p.z), p.z, 9, '#c3cad2', 6, 3); if (!quiet) rig.shake(p.force * 0.16); } })
      .on('bump', p => { snd('bump'); lint.burst(p.x, y(p.x, p.z), p.z, 6, '#ffffff', 5, 4); })
      .on('loop', l => {
        stitches.along(w.cloth, l.poly, true, red(), 0.24);
        if (!quiet) A.loop(l.combo, l.captured.length);
        const cols = this.stage.palette.petals, n = Math.min(46, 8 + l.area * 0.35);
        for (let i = 0; i < n; i++) { const p = l.poly[Math.floor((i / n) * l.poly.length)]; lint.burst(p.x, y(p.x, p.z), p.z, 1, cols[i % 3], 3, 8, 1.2); }
        if (quiet) return;
        rig.punch(Math.min(2.2, 0.5 + l.area / 90 + l.captured.length * 0.3)); rig.shake(0.1 + l.captured.length * 0.07);
        if (l.points > 20) H.float(`+${l.points}`, at(l.center.x, l.center.z));
        if (l.captured.length > 1) { const p = at(l.center.x, l.center.z, 4); H.float(`${l.captured.length} d’un coup !`, p, 'big'); if (!soft()) this.slow = 0.16; }
      })
      .on('capture', ({ e }) => { lint.burst(e.x, y(e.x, e.z) + e.y, e.z, 22, red(), 7, 9, 1.2); lint.burst(e.x, y(e.x, e.z) + e.y, e.z, 9, '#fff3dc', 6, 9); })
      .on('pierceKill', ({ e }) => { snd('pierce', w.combo); lint.burst(e.x, y(e.x, e.z), e.z, 18, '#b9a9c6', 6, 9); H.float('Transpercé', at(e.x, e.z)); if (!soft()) this.freeze = 0.05; })
      .on('mend', ({ t }) => { snd('mend'); stitches.darn(w.cloth, t.x, t.z, t.r, red()); lint.burst(t.x, y(t.x, t.z), t.z, 20, '#ffd76a', 6, 10, 1.2); H.float('Reprisé', at(t.x, t.z, 3.2)); })
      .on('cut', c => { snd('cut'); c.points.forEach((p, i) => { if (i % 3 === 0) lint.burst(p.x, y(p.x, p.z), p.z, 1, red(), 2, 5, 1.3); }); H.float('Fil coupé', at(c.x, c.z), 'bad'); })
      .on('hurt', p => { snd('hurt'); rig.shake(0.7); lint.burst(p.x, y(p.x, p.z), p.z, 24, '#e8edf2', 8, 9); if (!soft()) { this.stage.hurt(); this.freeze = 0.09; } })
      .on('shield', p => { snd('clang'); H.float('Protégé par le dé', at(p.x, p.z), 'big'); rig.shake(0.3); })
      .on('heal', p => { snd('heal'); H.float('Perle réparée', at(p.x, p.z, 3)); })
      .on('coin', () => snd('coin'))
      .on('spawn', ({ e }) => { lint.burst(e.x, y(e.x, e.z), e.z, 8, '#8d7f9c', 4, 6); const tip = TIPS[e.kind]; if (tip && !this.seen.has(e.kind) && !this.tutorial?.active) { this.seen.add(e.kind); H.tip(tip, 6.5); } })
      .on('tear', ({ t }) => { snd('tear'); rig.shake(0.25); lint.burst(t.x, y(t.x, t.z), t.z, 24, '#c3cad2', 6, 9); })
      .on('unravel', p => { snd('unravel'); lint.burst(p.x, y(p.x, p.z), p.z, 1, this.stage.palette.petals[0], 3, 5); })
      .on('aim', () => snd('aim')).on('snip', () => snd('snip')).on('hop', () => snd('hop'))
      .on('stuck', p => { snd('stuck'); rig.shake(0.22); lint.burst(p.x, y(p.x, p.z), p.z, 14, '#c3cad2', 6, 7); })
      .on('slam', p => { snd('slam'); rig.shake(0.35); lint.burst(p.x, y(p.x, p.z), p.z, 20, '#c3cad2', 9, 5); })
      .on('clang', p => { snd('clang'); H.float('Trop dur : encerclez-le', at(p.x, p.z, 3)); })
      .on('bossHit', b => { snd('boss'); rig.shake(0.6); rig.punch(2.5); lint.burst(b.x, y(b.x, b.z) + 1, b.z, 50, red(), 11, 12, 1.4); H.float(b.hits < 3 ? `Enlacée ${b.hits} fois` : 'Ligotée !', at(b.x, b.z, 5), 'big'); if (!soft()) this.slow = 0.35; })
      .on('won', () => this.onWon())
      .on('lost', () => { this.state = 'lost'; this.timer = 0; snd('lose'); lint.burst(w.needle.x, y(w.needle.x, w.needle.z), w.needle.z, 40, '#e8edf2', 9, 12, 1.4); H.tip(null); });
  }

  private collect() {
    const r = this.run!, w = this.world;
    r.time += w.time; r.captures += w.captures; r.bestLoop = Math.max(r.bestLoop, w.bestLoop); r.score += w.score; r.buttons += w.buttons;
    r.works.push({ palette: w.spec.palette, seed: w.spec.seed, mask: w.cloth.thumbnail() });
  }

  private onWon() {
    if (this.state !== 'play') return;
    const w = this.world, r = this.run!;
    this.state = 'won'; this.timer = 0; this.audio.play('win'); this.hud.tip(null); this.stage.rig.mode = 'show';
    // Les insectes restants s'en vont, les boutons au sol sont ramassés.
    for (const e of w.enemies) { e.dead = true; this.stage.lint.burst(e.x, 1, e.z, 14, '#b9a9c6', 6, 10); }
    for (const t of w.cloth.tears) t.mended = true;
    w.buttons += w.coins.length + 5; w.coins = [];
    this.collect(); r.hp = w.needle.hp;
    if (!this.save.data.tutorialDone) this.save.data.tutorialDone = true;
    this.tutorial = null;
    r.picking = r.hoop < RUN_LENGTH - 1;
    this.persist(); this.bot ??= new Autopilot(true);
  }

  private showPick() {
    const r = this.run!, rng = new Rng((r.seed ^ ((r.hoop + 1) * 7919)) + this.rerolls * 104729);
    const offer = rng.shuffle(NOTIONS.filter(n => r.notions.filter(x => x === n.id).length < n.max)).slice(0, 3);
    this.ui.pick(r, offer, this.maxHp, {
      take: n => this.take(n),
      heal: () => { r.buttons -= SHOP.heal; r.hp++; this.audio.play('heal'); this.persist(); this.showPick(); },
      reroll: () => { r.buttons -= SHOP.reroll; this.rerolls++; this.persist(); this.showPick(); },
    });
  }
  private take(n: Notion) {
    const r = this.run!; if (this.busy) return;
    r.notions.push(n.id); if (n.id === 'acier') r.hp++;
    r.hp = clamp(r.hp, 1, this.maxHp); r.hoop++; r.picking = false; this.rerolls = 0; this.persist();
    this.busy = true; void this.ui.wipe(() => { this.busy = false; this.startHoop(); });
  }

  private finish(won: boolean) {
    const r = this.run!, b = this.save.data.best, record = r.score > b.score;
    this.state = 'end'; if (won) b.wins++;
    b.score = Math.max(b.score, r.score); b.hoop = Math.max(b.hoop, r.hoop + 1);
    this.run = null; this.persist(); this.hud.show(false);
    this.ui.end(won, r, record, { again: () => void this.ui.wipe(() => this.newRun()), title: () => void this.ui.wipe(() => this.enterTitle()) });
  }

  // ——— Boucle ———

  update(real: number) {
    this.input.poll();
    const w = this.world; let dt = 0;
    if (!this.paused) {
      dt = Math.min(real, 0.05) * (this.state === 'title' ? 1 : this.save.data.settings.speed);
      if (this.freeze > 0) { this.freeze -= real; dt = 0; }
      if (this.slow > 0) { this.slow -= real; dt *= 0.3; }
      const steps = Math.ceil(dt / (1 / 60) - 0.01);
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        w.update(h, this.bot ? this.bot.steer(h, w) : this.input.steer(w.needle.x, w.needle.z));
        this.tutorial?.update(h);
      }
      this.sounds(w, dt);
    }
    this.timer += this.paused ? 0 : real;
    if (this.state === 'won' && this.timer > 3.6) { if (this.run!.hoop >= RUN_LENGTH - 1) this.finish(true); else { this.state = 'pick'; this.hud.show(false); this.showPick(); } }
    if (this.state === 'lost' && this.timer > 1.7) { this.collect(); this.finish(false); }

    this.stage.update(dt, Math.min(real, 0.05));
    if (this.run) {
      const live = this.state === 'play' || this.state === 'lost', n = w.needle;
      this.hud.update(real, w, this.run.score + (live ? w.score : 0), this.run.buttons + (live ? w.buttons : 0), this.stage.project(n.x, n.y, n.z), this.stage.threadColor);
    }
  }

  private sounds(w: World, dt: number) {
    const n = w.needle, on = this.state === 'play', A = this.audio;
    A.glide(n.speed, n.mode === 'under', on && n.mode !== 'air'); A.muffle(on && n.mode === 'under');
    if (on && n.mode === 'over' && (this.stitchAt += n.speed * dt) > 1.46) { this.stitchAt = 0; A.play('stitch'); }
    const threat = !on ? 0 : w.enemies.reduce((s, e) => s + (e.kind === 'boss' ? 0.8 : e.kind === 'moth' ? 0.09 : 0.28), 0.12);
    A.intensity += (Math.min(1, threat) - A.intensity) * Math.min(1, dt * 0.8);
  }
}
