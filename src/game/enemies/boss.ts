import type { World } from '../world';
import { Scissors } from './scissors';

/** La Grande Cisaille : trois enlacements, une charge de plus à chaque phase. */
export class Boss extends Scissors {
  readonly kind = 'boss';
  r = 2.2; reach = 26;
  hits = 0;
  protected aimTime = 1.05; protected stuckTime = 4.4; protected chargeSpeed = 31;
  protected walk = 4; protected hitRadius = 2; protected cooldown = 2.2;

  protected charges() { return this.hits + 1; }
  protected onChargeEnd(w: World) {
    if (this.hits > 0 && w.cloth.tears.filter(t => !t.mended).length < 3) w.openTear();
  }

  onLoop(w: World): boolean {
    if (this.state !== 'stuck') return false;
    this.hits++; this.flash = 1;
    w.events.emit('bossHit', { x: this.x, z: this.z, hits: this.hits });
    w.cloth.ripple(this.x, this.z, 0.9);
    if (this.hits >= 3) return true;
    this.set('idle'); this.cooldown = 2.4;
    for (let i = 0; i < 1 + this.hits; i++) w.spawnFromRim(i === 2 ? 'larva' : 'moth');
    return false;
  }
  onStun() {}
}
