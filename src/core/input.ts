import type { Steer } from '../game/needle';

export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';
export type Device = 'keys' | 'mouse' | 'pad';

/** Clavier (positions physiques), souris et manette réunis en une seule intention. */
export class Input {
  device: Device = 'keys';
  onMenu: (a: MenuAction) => void = () => {};
  onPause: () => void = () => {};
  onFirst: () => void = () => {};
  /** Convertit le curseur en point de la toile. */
  pick: (x: number, y: number) => { x: number; z: number } | null = () => null;
  private keys = new Set<string>(); private mx = 0; private my = 0; private left = false; private right = false;
  private padPrev: boolean[] = []; private padAxis = 0; private started = false;
  /** Bloque la plongée tant que la touche qui a validé un menu n'est pas relâchée. */
  private latch = false;

  constructor(target: HTMLElement) {
    const first = () => { if (!this.started) { this.started = true; this.onFirst(); } };
    addEventListener('keydown', ev => {
      first();
      const typing = (ev.target as HTMLElement | null)?.tagName === 'INPUT';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code) && !typing && (ev.target as HTMLElement)?.tagName !== 'BUTTON') ev.preventDefault();
      if (ev.repeat) return;
      this.keys.add(ev.code); this.device = 'keys';
      const nav: Record<string, MenuAction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
      if (nav[ev.code] && !(typing && (nav[ev.code] === 'left' || nav[ev.code] === 'right'))) { if (typing) ev.preventDefault(); this.onMenu(nav[ev.code]); }
      if (ev.code === 'Escape' || ev.code === 'KeyP') this.onPause();
    });
    addEventListener('keyup', ev => { this.keys.delete(ev.code); });
    addEventListener('blur', () => this.release());
    addEventListener('pointermove', ev => { this.mx = ev.clientX; this.my = ev.clientY; });
    addEventListener('pointerdown', first);
    target.addEventListener('pointerdown', ev => {
      this.mx = ev.clientX; this.my = ev.clientY; this.device = 'mouse';
      if (ev.button === 0) this.left = true; if (ev.button === 2) this.right = true;
    });
    addEventListener('pointerup', ev => { if (ev.button === 0) this.left = false; if (ev.button === 2) this.right = false; });
    addEventListener('contextmenu', ev => ev.preventDefault());
  }

  release() { this.keys.clear(); this.left = this.right = false; }
  waitRelease() { this.latch = true; }

  private pad(): Gamepad | null {
    for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) return p;
    return null;
  }

  /** À appeler à chaque image : transforme la manette en actions de menu. */
  poll() {
    const p = this.pad(); if (!p) return;
    const b = p.buttons.map(x => x.pressed), hit = (i: number) => b[i] && !this.padPrev[i];
    if (b.some(Boolean)) { this.device = 'pad'; if (!this.started) { this.started = true; this.onFirst(); } }
    if (hit(12)) this.onMenu('up'); if (hit(13)) this.onMenu('down'); if (hit(14)) this.onMenu('left'); if (hit(15)) this.onMenu('right');
    if (hit(0)) this.onMenu('ok'); if (hit(1)) this.onMenu('back'); if (hit(9)) this.onPause();
    const ax = Math.abs(p.axes[1]) > 0.6 ? Math.sign(p.axes[1]) : Math.abs(p.axes[0]) > 0.6 ? 2 * Math.sign(p.axes[0]) : 0;
    if (ax && ax !== this.padAxis) this.onMenu(ax === 1 ? 'down' : ax === -1 ? 'up' : ax === 2 ? 'right' : 'left');
    this.padAxis = ax; this.padPrev = b;
  }

  steer(nx: number, nz: number): Steer {
    const k = this.keys, has = (...c: string[]) => c.some(x => k.has(x));
    let x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0), z = (has('KeyS', 'ArrowDown') ? 1 : 0) - (has('KeyW', 'ArrowUp') ? 1 : 0);
    let dive = has('Space', 'ShiftLeft', 'ShiftRight') || this.right;
    const p = this.pad();
    if (p) {
      const ax = p.axes[0] ?? 0, az = p.axes[1] ?? 0;
      if (Math.hypot(ax, az) > 0.22) { x = ax; z = az; this.device = 'pad'; }
      if (p.buttons[14]?.pressed) x = -1; if (p.buttons[15]?.pressed) x = 1; if (p.buttons[12]?.pressed) z = -1; if (p.buttons[13]?.pressed) z = 1;
      if (p.buttons[0]?.pressed || (p.buttons[7]?.value ?? 0) > 0.4) dive = true;
    }
    if (this.left && !x && !z) {
      const t = this.pick(this.mx, this.my);
      if (t) { x = t.x - nx; z = t.z - nz; if (Math.hypot(x, z) < 0.8) x = z = 0; }
    }
    if (!dive) this.latch = false;
    const l = Math.hypot(x, z);
    return { x: l > 1 ? x / l : x, z: l > 1 ? z / l : z, dive: dive && !this.latch };
  }
}
