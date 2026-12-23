export interface Palette {
  id: string; name: string;
  ground: string; groundAlt: string;
  petals: string[]; heart: string; leaf: string[]; accent: string;
  /** Tonalité de la musique (demi-tons au-dessus de ré). */
  key: number;
}

export const PALETTES: Palette[] = [
  { id: 'verger', name: 'Verger', ground: '#1F6B4A', groundAlt: '#2A8159', petals: ['#F7B32B', '#F4F1DE', '#EF6F4C'], heart: '#7A2E1D', leaf: ['#8CC152', '#B9DB6B'], accent: '#F9D976', key: 0 },
  { id: 'minuit', name: 'Minuit', ground: '#223A8F', groundAlt: '#2E4BB0', petals: ['#F2E3B3', '#7FC8F8', '#F6A6C1'], heart: '#F0A202', leaf: ['#4CB6A5', '#8FE0C6'], accent: '#F7F3D6', key: -2 },
  { id: 'agrumes', name: 'Agrumes', ground: '#E8871E', groundAlt: '#F29F3D', petals: ['#FFF3D1', '#FFD93D', '#2C7DA0'], heart: '#9C2C13', leaf: ['#2D6A4F', '#40916C'], accent: '#FFE9A8', key: 3 },
  { id: 'pivoine', name: 'Pivoine', ground: '#A6215A', groundAlt: '#BF3570', petals: ['#FFC2D4', '#FFE9C9', '#F9844A'], heart: '#F9C74F', leaf: ['#1F7A6D', '#53B5A0'], accent: '#FFD6E0', key: 5 },
  { id: 'lagon', name: 'Lagon', ground: '#0F8B8D', groundAlt: '#17A5A3', petals: ['#FDF0D5', '#FF7F6B', '#FFD166'], heart: '#143642', leaf: ['#9BE564', '#D7F2A2'], accent: '#C9F2E7', key: -4 },
];
