type Handler<T> = (payload: T) => void;

export class Emitter<M> {
  private map = new Map<keyof M, Handler<never>[]>();
  on<K extends keyof M>(k: K, fn: Handler<M[K]>) {
    const l = this.map.get(k) ?? [];
    l.push(fn as Handler<never>);
    this.map.set(k, l);
    return this;
  }
  emit<K extends keyof M>(k: K, payload: M[K]) {
    for (const fn of this.map.get(k) ?? []) (fn as Handler<M[K]>)(payload);
  }
}
