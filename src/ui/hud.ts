import { describe } from '../data/hoops';
import { NOTIONS } from '../data/notions';
import { COMBO } from '../data/tuning';
import type { World } from '../game/world';
import { el, fmt, replay } from './dom';
import { icon } from './icons';

/** Interface en jeu. N'écrit dans la page que ce qui a changé. */
export class Hud {
  readonly root = el('div', 'hud off');
  private pearls = el('div', 'pearls'); private reel = el('div', 'reel', '<svg viewBox="0 0 32 38"><path d="M5 4h22M5 34h22M9 4v30M23 4v30" stroke="#f3d9ae"/><path class="y" d="M9 11h14M9 16h14M9 21h14M9 26h14" stroke-width="5"/></svg><div class="track"><b></b></div>');
  private goal = el('div', 'goal label', '<div class="what"></div><div class="bar"><b></b></div>');
  private score = el('div', 'score'); private coins = el('div', 'coins', '<span></span><i class="btn-dot"></i>');
  private combo = el('div', 'combo', '<span class="t">Ferveur </span><span class="x"></span><div class="fuse"></div>');
  private bag = el('div', 'bag'); private tipBox = el('div', 'tip label');
  private breath = el('div', 'breath', '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15.9"/><circle cx="20" cy="20" r="15.9"/></svg>');
  private floats = el('div'); private last: Record<string, string | number> = {}; private tipTimer = 0; private shownScore = 0;

  constructor() {
    const tl = el('div', 'tl'), tr = el('div', 'tr');
    tl.append(this.pearls, this.reel); tr.append(this.score, this.coins, this.combo);
    this.root.append(tl, this.goal, tr, this.bag, this.breath, this.floats, this.tipBox);
    this.tipBox.setAttribute('role', 'status');
  }
  show(on: boolean) { this.root.classList.toggle('off', !on); if (!on) this.floats.replaceChildren(); }

  private changed(k: string, v: string | number) { if (this.last[k] === v) return false; this.last[k] = v; return true; }

  begin(notions: string[], score: number) {
    this.last = {}; this.shownScore = score; this.floats.replaceChildren();
    this.bag.innerHTML = notions.map(id => { const n = NOTIONS.find(x => x.id === id); return n ? `<span title="${n.name}">${icon(n.icon)}</span>` : ''; }).join('');
  }

  update(dt: number, w: World, score: number, buttons: number, needlePos: { x: number; y: number }, thread: string) {
    const n = w.needle;
    if (this.changed('hp', `${n.hp}/${n.maxHp}/${n.shield}`)) this.pearls.innerHTML = Array.from({ length: n.maxHp }, (_, i) => `<i class="${i < n.hp ? '' : 'out'} ${n.shield && i === n.hp - 1 ? 'shield' : ''}"></i>`).join('');
    const left = 1 - w.thread.length / w.thread.maxLength;
    if (this.changed('reel', left.toFixed(2))) (this.reel.querySelector('b') as HTMLElement).style.transform = `scaleX(${left.toFixed(2)})`;
    if (this.changed('thread', thread)) { this.root.style.setProperty('--thread', thread); (this.reel.querySelector('.y') as SVGElement).style.stroke = thread; }

    const goal = w.spec.goal, p = Math.min(goal, w.progress), unit = w.spec.objective === 'cover' ? ' %' : '';
    if (this.changed('goal', `${p}/${goal}/${w.spec.index}`)) {
      this.goal.querySelector('.what')!.innerHTML = `${describe(w.spec).title} <span class="count">${p}${unit ? '' : `/${goal}`}${unit}${unit ? ` sur ${goal} %` : ''}</span>`;
      (this.goal.querySelector('.bar b') as HTMLElement).style.transform = `scaleX(${p / goal})`;
      if (p > 0 && w.spec.objective !== 'cover') replay(this.goal, 'pop');
    }
    this.shownScore += (score - this.shownScore) * Math.min(1, dt * 9); if (score - this.shownScore < 1) this.shownScore = score;
    const s = fmt(this.shownScore); if (this.changed('score', s)) this.score.textContent = s;
    if (this.changed('coins', buttons)) this.coins.firstElementChild!.textContent = String(buttons);
    this.combo.classList.toggle('on', w.combo > 1);
    if (this.changed('combo', w.combo) && w.combo > 1) { const x = this.combo.querySelector('.x')!; x.textContent = `×${w.combo}`; replay(x, 'pop'); }
    if (w.combo > 1) (this.combo.querySelector('.fuse') as HTMLElement).style.transform = `scaleX(${Math.max(0, w.comboTime / COMBO.window).toFixed(3)})`;

    const b = n.breath, show = b < 0.995 && w.state === 'play';
    this.breath.style.opacity = show ? '1' : '0';
    if (show) {
      this.breath.style.transform = `translate(${needlePos.x + 44}px, ${needlePos.y - 38}px)`;
      (this.breath.querySelectorAll('circle')[1] as SVGCircleElement).style.strokeDashoffset = String(100 - b * 100);
      this.breath.classList.toggle('low', b < 0.3);
    }
    if (this.tipTimer > 0 && (this.tipTimer -= dt) <= 0) this.tipBox.classList.remove('on');
  }

  /** Message contextuel ; durée 0 = jusqu'au prochain. */
  tip(html: string | null, seconds = 0) {
    if (!html) { this.tipBox.classList.remove('on'); this.tipTimer = 0; return; }
    this.tipBox.innerHTML = html; this.tipBox.classList.add('on'); this.tipTimer = seconds;
  }
  float(text: string, at: { x: number; y: number }, cls = '') {
    if (this.floats.childElementCount > 14) this.floats.firstElementChild!.remove();
    const f = el('div', `float ${cls}`); f.textContent = text; f.style.left = `${at.x}px`; f.style.top = `${at.y}px`;
    f.addEventListener('animationend', () => f.remove()); this.floats.append(f);
  }
  card(w: World, total: number) {
    this.root.querySelectorAll('.card-in').forEach(n => n.remove());
    const d = describe(w.spec), c = el('div', 'card-in label', `<small>Tambour ${w.spec.index + 1} sur ${total}</small><h2>${d.title}</h2><p>${d.goal}</p>`);
    c.addEventListener('animationend', () => c.remove()); this.root.append(c);
  }
}
