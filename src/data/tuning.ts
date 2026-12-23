/** Tous les réglages de sensation et d'équilibrage du joueur, au même endroit. */
export const ARENA_R = 26;

export const NEEDLE = {
  hp: 5,
  cruise: 11.5, idle: 3.2, accel: 9, turn: 8.5,
  underSpeed: 1.38, airSpeed: 1.12, airTurn: 5,
  breath: 1.7, breathRegen: 0.95, minBreath: 0.22,
  gravity: 27, leapMin: 6.4, leapMax: 12.2, leapCharge: 0.65,
  pierceRadius: 1.7, stunRadius: 2.4, stunTime: 1.6,
  invuln: 1.6,
};

export const THREAD = {
  length: 58, step: 0.42, maxPoints: 420,
  minArea: 3, tailSnap: 1.5, gnawTime: 1.7,
};

export const COMBO = { window: 7, max: 8 };
export const SHOP = { heal: 15, reroll: 10 };
/** Vitesse des ondulations : partagée par le shader, le relief et les dégâts d'onde. */
export const RIPPLE_SPEED = 13;
