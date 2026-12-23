export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
}
/** Relance une animation CSS. */
export function replay(n: Element, cls: string) { n.classList.remove(cls); void (n as HTMLElement).offsetWidth; n.classList.add(cls); }
export const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR');
export const clock = (s: number) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')}`;
