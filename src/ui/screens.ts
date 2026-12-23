import type { MenuAction } from '../core/input';
import type { Notion } from '../data/notions';
import { PALETTES } from '../data/palettes';
import { SHOP } from '../data/tuning';
import { HALF } from '../game/cloth';
import { motifFor } from '../render/clothView';
import { TILE } from '../render/motifs';
import { THREADS } from '../render/stage';
import type { RunSave, SaveData, Settings } from '../save/save';
import { clock, el, fmt } from './dom';
import { icon } from './icons';

const btn = (label: string, fn: () => void, cls = '') => { const b = el('button', `b ${cls}`, label); b.type = 'button'; b.addEventListener('click', fn); return b; };

/** Dessine un tambour terminé à partir de son masque sauvegardé. */
export function drawWork(work: { palette: number; mask: string }): HTMLCanvasElement {
  const D = 320, cv = el('canvas'), n = 64, small = el('canvas'); cv.width = cv.height = D; small.width = small.height = n;
  const sg = small.getContext('2d')!, img = sg.createImageData(n, n);
  for (let i = 0; i < n * n; i++) img.data[i * 4 + 3] = (parseInt(work.mask[i >> 2] ?? '0', 16) >> (3 - (i & 3))) & 1 ? 255 : 0;
  sg.putImageData(img, 0, 0);
  const pal = PALETTES[work.palette] ?? PALETTES[0], layer = el('canvas'); layer.width = layer.height = D;
  const lg = layer.getContext('2d')!, m = motifFor(pal).color, t = (D * TILE) / (HALF * 2);
  lg.imageSmoothingEnabled = true; lg.imageSmoothingQuality = 'high'; lg.drawImage(small, 0, 0, D, D); lg.globalCompositeOperation = 'source-in';
  const pat = el('canvas'); pat.width = pat.height = D; const pg = pat.getContext('2d')!; pg.imageSmoothingQuality = 'high';
  for (let x = D / 2 - t * 2; x < D; x += t) for (let y = D / 2 - t * 2; y < D; y += t) pg.drawImage(m, x, y, t + 0.5, t + 0.5);
  lg.drawImage(pat, 0, 0);
  const g = cv.getContext('2d')!; g.fillStyle = '#aebac6'; g.fillRect(0, 0, D, D);
  g.fillStyle = 'rgba(70,90,120,.13)'; for (let i = 0; i < D; i += 4) { g.fillRect(i, 0, 1.4, D); g.fillRect(0, i, D, 1.4); }
  g.drawImage(layer, 0, 0);
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Broderie « ${pal.name} »`);
  return cv;
}

/** Tous les écrans, avec navigation clavier et manette. */
export class Screens {
  readonly root = el('div'); private readonly wipeEl = el('div', 'wipe');
  onSound: (n: 'ui' | 'hover' | 'pick') => void = () => {};
  /** Action de la touche retour sur l'écran courant. */
  private back: (() => void) | null = null;
  constructor() { this.root.append(this.wipeEl); this.root.addEventListener('click', e => { if ((e.target as Element).closest('.b')) this.onSound('ui'); }); this.root.addEventListener('focusin', () => this.onSound('hover')); }

  get open() { return !!this.root.querySelector('.screen'); }
  close() { this.root.querySelectorAll('.screen').forEach(n => n.remove()); this.back = null; }
  private mount(cls: string, name: string, kids: (Node | string)[], back: (() => void) | null = null) {
    this.close(); const s = el('div', `screen ${cls}`); s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', name); s.append(...kids); this.root.prepend(s); this.back = back;
    s.querySelector<HTMLElement>('[data-first], button:not(:disabled), input, select')?.focus({ preventScroll: true });
    return s;
  }

  nav(a: MenuAction): boolean {
    const s = this.root.querySelector('.screen'); if (!s) return false;
    if (a === 'back') { this.back?.(); return true; }
    const list = [...s.querySelectorAll<HTMLElement>('button:not(:disabled), input, select')], cur = document.activeElement as HTMLElement | null;
    if (a === 'ok') { if (cur && list.includes(cur)) cur.click(); return true; }
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (a === 'left' || a === 'right')) { a === 'left' ? cur.stepDown() : cur.stepUp(); cur.dispatchEvent(new Event('input')); return true; }
    if (!cur || !list.includes(cur)) { list[0]?.focus(); return true; }
    // Élément le plus proche dans la direction demandée.
    const r = cur.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; let best: HTMLElement | null = null, bd = Infinity;
    for (const n of list) {
      if (n === cur) continue; const q = n.getBoundingClientRect(), dx = q.x + q.width / 2 - cx, dy = q.y + q.height / 2 - cy;
      const main = a === 'up' ? -dy : a === 'down' ? dy : a === 'left' ? -dx : dx, side = a === 'up' || a === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (main > 8 && main + side * 2 < bd) { bd = main + side * 2; best = n; }
    }
    best?.focus(); return true;
  }

  /** Rideau circulaire : masque les chargements. */
  async wipe(fn: () => void) {
    this.wipeEl.classList.add('on'); await new Promise(r => setTimeout(r, 380));
    fn();
    // Trois images rendues derrière le rideau : textures et ombres sont prêtes à l'ouverture.
    for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
    this.wipeEl.classList.remove('on');
  }

  title(d: SaveData, o: { play(): void; resume(): void; settings(): void }) {
    const m = el('div', 'menu');
    if (d.run) m.append(btn(`Reprendre au tambour ${d.run.hoop + 1}`, o.resume, 'main'));
    m.append(btn('Nouvelle partie', o.play, d.run ? '' : 'main'), btn('Réglages', o.settings));
    const best = d.best.score > 0 ? `Meilleur ouvrage : ${fmt(d.best.score)} points` : 'Une aiguille, un fil rouge, un monde à recoudre.';
    this.mount('title-menu', 'Menu principal', [m, el('p', 'sub', best)]);
  }

  confirm(title: string, text: string, yes: string, fn: () => void, no: () => void) {
    const r = el('div', 'row'), n = btn('Annuler', no); n.dataset.first = ''; r.append(btn(yes, fn, 'main'), n);
    this.mount('dim', title, [el('h1', '', title), el('p', 'sub', text), r], no);
  }

  pause(o: { resume(): void; settings(): void; quit(): void }) {
    const m = el('div', 'menu'); m.append(btn('Reprendre', o.resume, 'main'), btn('Réglages', o.settings), btn('Quitter vers le titre', o.quit));
    this.mount('dim', 'Pause', [el('h1', '', 'Pause'), m, el('p', 'sub', 'Si vous quittez, la partie reprendra au début de ce tambour.')], o.resume);
  }

  pick(run: RunSave, offer: Notion[], maxHp: number, o: { take(n: Notion): void; heal(): void; reroll(): void }) {
    const cards = el('div', 'cards');
    offer.forEach((n, i) => {
      const own = run.notions.filter(x => x === n.id).length, b = el('button', 'notion', `<div class="wound">${icon(n.icon)}</div><div><h2>${n.name}</h2><p>${n.desc}</p>${own ? `<p class="own">Déjà ${own} en poche</p>` : ''}</div>`);
      b.type = 'button'; if (!i) b.dataset.first = ''; b.addEventListener('click', () => { this.onSound('pick'); o.take(n); }); cards.append(b);
    });
    const price = (n: number) => `${n} <i class="btn-dot" style="vertical-align:-3px"></i>`, r = el('div', 'row');
    const heal = btn(run.hp >= maxHp ? 'Perles au complet' : `Réparer une perle, ${price(SHOP.heal)}`, o.heal, 'small'); heal.disabled = run.hp >= maxHp || run.buttons < SHOP.heal;
    const roll = btn(`Autres fournitures, ${price(SHOP.reroll)}`, o.reroll, 'small'); roll.disabled = run.buttons < SHOP.reroll;
    r.append(heal, roll);
    this.mount('dim', 'Choisir une fourniture', [el('h1', '', 'Choisissez une fourniture'), el('p', 'sub', `Perles : ${run.hp} sur ${maxHp}. Boutons : ${run.buttons}.`), cards, r]);
  }

  end(won: boolean, run: RunSave, record: boolean, o: { again(): void; title(): void }) {
    const works = el('div', 'works'); for (const w of run.works) works.append(drawWork(w));
    const st = el('div', 'stats', [['Score', fmt(run.score)], ['Temps', clock(run.time)], ['Insectes capturés', String(run.captures)], ['Meilleure boucle', String(run.bestLoop)]].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join(''));
    const r = el('div', 'row'); r.append(btn('Nouvel ouvrage', o.again, 'main'), btn('Écran-titre', o.title));
    this.mount('dim', won ? 'Victoire' : 'Défaite', [el('h1', '', won ? 'L’ouvrage est sauvé' : 'L’aiguille a cassé'),
      el('p', 'sub', `${won ? 'Voici ce que votre fil a brodé.' : 'Voici ce que votre fil a eu le temps de broder.'}${record ? ' C’est votre meilleur score.' : ''}`), works, st, r]);
  }

  settings(s: Settings, saveOk: boolean, o: { change(): void; reset(): void; back(): void }) {
    const p = el('div', 'panel label', '<h2>Réglages</h2>');
    const row = (name: string, hint: string, c: HTMLElement) => { const l = el('label', 'opt', `<span>${name}${hint ? `<small>${hint}</small>` : ''}</span>`); l.append(c); p.append(l); };
    const range = (name: string, k: 'master' | 'music' | 'sfx' | 'shake' | 'speed', min = 0, hint = '') => { const i = el('input'); i.type = 'range'; i.min = String(min); i.max = '1'; i.step = '0.1'; i.value = String(s[k]); i.addEventListener('input', () => { s[k] = +i.value; o.change(); }); row(name, hint, i); };
    const select = (name: string, opts: [string, string][], v: string, fn: (v: string) => void, hint = '') => { const e = el('select'); for (const [a, b] of opts) e.add(new Option(b, a, false, a === v)); e.addEventListener('change', () => { fn(e.value); o.change(); }); row(name, hint, e); };
    range('Volume général', 'master'); range('Musique', 'music'); range('Effets sonores', 'sfx');
    select('Qualité graphique', [['auto', 'Automatique'], ['high', 'Élevée'], ['low', 'Légère']], s.quality, v => { s.quality = v as Settings['quality']; }, 'La qualité légère retire les ombres');
    select('Couleur du fil', Object.entries(THREADS).map(([k, t]) => [k, t.name]), s.thread, v => { s.thread = v; });
    range('Vitesse du jeu', 'speed', 0.7, 'Baissez-la pour avoir plus de temps'); range('Secousses de la caméra', 'shake');
    const c = el('input'); c.type = 'checkbox'; c.checked = s.softFx; c.addEventListener('change', () => { s.softFx = c.checked; o.change(); }); row('Effets adoucis', 'Ni voile rouge, ni ralentis', c);
    if (!saveOk) p.append(el('p', '', 'Ce navigateur bloque la sauvegarde : votre progression sera perdue à la fermeture.'));
    const r = el('div', 'row'); r.append(btn('Retour', o.back, 'main small'), btn('Effacer la progression', o.reset, 'small')); p.append(r);
    this.mount('dim', 'Réglages', [p], o.back);
  }
}
