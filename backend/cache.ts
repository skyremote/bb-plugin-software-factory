/**
 * Shares one read between open views, then keeps the answer for `ttl` ms.
 * Failures are never kept and an expired answer is never served.
 */
export class SharedReads<T> {
  private readonly entries = new Map<string, { value: Promise<T>; expires: number }>();
  private readonly ttl: number;
  private readonly limit: number;
  constructor(ttl: number, limit: number) { this.ttl = ttl; this.limit = limit; }

  get(key: string, read: () => Promise<T>): Promise<T> {
    const now = Date.now();
    for (const [name, entry] of this.entries) if (entry.expires <= now) this.entries.delete(name);
    const shared = this.entries.get(key);
    if (shared) return shared.value;
    if (this.entries.size >= this.limit) this.entries.delete(this.entries.keys().next().value!);
    const entry = { value: read(), expires: Infinity };
    this.entries.set(key, entry);
    entry.value.then(
      () => { entry.expires = Date.now() + this.ttl; },
      () => { if (this.entries.get(key) === entry) this.entries.delete(key); },
    );
    return entry.value;
  }

  clear(): void { this.entries.clear(); }
}
