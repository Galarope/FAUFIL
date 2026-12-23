/** Icônes originales, tracées comme un point de tige. */
const P: Record<string, string> = {
  spool: '<path d="M9 7h22M9 33h22M12 7v5h16V7M12 33v-5h16v5M13 16h14M13 20h14M13 24h14"/>',
  drop: '<path d="M20 6c6 8 10 13 10 18a10 10 0 0 1-20 0c0-5 4-10 10-18Z"/><path d="M15 25a5 5 0 0 0 5 5"/>',
  eye: '<path d="M31 9 14 26"/><ellipse cx="11" cy="29" rx="7" ry="3.6" transform="rotate(-45 11 29)"/>',
  pearl: '<circle cx="20" cy="20" r="11"/><path d="M14 18a7 7 0 0 1 6-5"/>',
  bolt: '<path d="M6 14h14M4 20h12M6 26h14M20 10l14 10-14 10 4-10Z"/>',
  barb: '<path d="M4 20h32M10 14l5 12M15 14l-5 12M25 14l5 12M30 14l-5 12"/>',
  knot: '<circle cx="18" cy="17" r="10"/><path d="M10 24c6 4 12 5 24 5M25 24l-4 9"/>',
  border: '<circle cx="20" cy="20" r="8"/><circle cx="20" cy="20" r="14" stroke-dasharray="5 4"/>',
  pompom: '<circle cx="20" cy="20" r="7"/><path d="M20 5v6M20 29v6M5 20h6M29 20h6M9 9l5 5M26 26l5 5M31 9l-5 5M14 26l-5 5"/>',
  hem: '<path d="M7 33A24 24 0 0 1 33 7"/><path d="M12 35c0-13 10-23 23-23" stroke-dasharray="4 4"/><path d="M8 22l14 14M22 8l10 12"/>',
  leap: '<path d="M4 28h9M27 28h9"/><path d="M12 28C14 10 26 10 28 28" stroke-dasharray="4 4"/><path d="M20 5v8M16 9l4-4 4 4"/>',
  point: '<path d="M20 4v26M14 12l6-8 6 8"/><path d="M8 31c4-4 20-4 24 0"/>',
  thimble: '<path d="M12 32V16a8 8 0 0 1 16 0v16M9 32h22"/><path d="M17 15h.1M23 15h.1M20 20h.1M16 25h.1M24 25h.1"/>',
  gold: '<path d="m20 5 4 10 11 1-8 7 2 11-9-6-9 6 2-11-8-7 11-1Z"/>',
};
export const icon = (name: string) => `<svg viewBox="0 0 40 40" aria-hidden="true">${P[name] ?? ''}</svg>`;
