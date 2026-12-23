/** Modificateurs de la partie en cours. Chaque notion agit uniquement par ici. */
export interface Mods {
  threadLength: number; gnawTime: number; breath: number; speed: number; maxHp: number;
  leap: number; stunRadius: number; pierceRadius: number;
  slipKnot: number; border: number; pompom: number; barbed: boolean; hem: boolean;
  thimble: boolean; goldThread: boolean;
}

export const baseMods = (): Mods => ({
  threadLength: 1, gnawTime: 1, breath: 1, speed: 1, maxHp: 0, leap: 1, stunRadius: 1,
  pierceRadius: 1, slipKnot: 0, border: 0, pompom: 0,
  barbed: false, hem: false, thimble: false, goldThread: false,
});

export interface Notion {
  id: string; name: string; desc: string; icon: string;
  /** Nombre d'exemplaires cumulables. */
  max: number;
  apply(m: Mods): void;
}

export const NOTIONS: Notion[] = [
  { id: 'bobine', name: 'Grande bobine', icon: 'spool', max: 3, desc: 'Fil 25 % plus long.', apply: m => { m.threadLength += 0.25; } },
  { id: 'cire', name: 'Fil ciré', icon: 'drop', max: 2, desc: 'Les mites mettent deux fois plus de temps à couper le fil.', apply: m => { m.gnawTime *= 2; } },
  { id: 'chas', name: 'Chas élargi', icon: 'eye', max: 2, desc: 'Souffle 40 % plus long sous la toile.', apply: m => { m.breath += 0.4; } },
  { id: 'acier', name: 'Acier trempé', icon: 'pearl', max: 2, desc: 'Une perle de vie en plus, et une perle réparée.', apply: m => { m.maxHp += 1; } },
  { id: 'pointe', name: 'Pointe vive', icon: 'bolt', max: 2, desc: 'Vous filez 12 % plus vite.', apply: m => { m.speed += 0.12; } },
  { id: 'barbele', name: 'Fil barbelé', icon: 'barb', max: 1, desc: 'Une mite qui touche le fil reste accrochée, étourdie.', apply: m => { m.barbed = true; } },
  { id: 'noeud', name: 'Nœud coulant', icon: 'knot', max: 2, desc: 'Fermer une boucle aspire aussi les insectes proches.', apply: m => { m.slipKnot += 2.6; } },
  { id: 'surjet', name: 'Surjet', icon: 'border', max: 2, desc: 'La broderie déborde de vos boucles.', apply: m => { m.border += 1.1; } },
  { id: 'pompon', name: 'Pompons', icon: 'pompom', max: 2, desc: 'Chaque insecte capturé brode un disque autour de lui.', apply: m => { m.pompom += 2.6; } },
  { id: 'ourlet', name: 'Ourlet', icon: 'hem', max: 1, desc: 'Le cercle de bois ferme vos boucles : longez-le, ressortez, revenez-y.', apply: m => { m.hem = true; } },
  { id: 'biche', name: 'Saut de biche', icon: 'leap', max: 2, desc: 'Bonds plus hauts. L’atterrissage étourdit bien plus loin.', apply: m => { m.leap += 0.18; m.stunRadius += 0.9; } },
  { id: 'chape', name: 'Pointe de tapissier', icon: 'point', max: 1, desc: 'Le jaillissement transperce deux fois plus large.', apply: m => { m.pierceRadius *= 2; } },
  { id: 'de', name: 'Dé porte-bonheur', icon: 'thimble', max: 1, desc: 'Le premier coup de chaque tambour ne compte pas.', apply: m => { m.thimble = true; } },
  { id: 'or', name: 'Fil d’or', icon: 'gold', max: 1, desc: 'Capturer quatre insectes d’une seule boucle répare une perle.', apply: m => { m.goldThread = true; } },
];

export function modsFrom(ids: readonly string[]): Mods {
  const m = baseMods();
  for (const id of ids) NOTIONS.find(n => n.id === id)?.apply(m);
  return m;
}
