/** Decoded-buffer LRU with a byte budget (default 40 MB: about 400 spoken clips). Keeps a 2-4 GB tablet calm. */
export class BufferCache {
  private map = new Map<string, AudioBuffer>();
  bytes = 0;
  constructor(public budget = 40 * 1024 * 1024) {}
  static size(b: AudioBuffer): number { return b.length * b.numberOfChannels * 4; }
  get(k: string): AudioBuffer | undefined {
    const v = this.map.get(k);
    if (v) { this.map.delete(k); this.map.set(k, v); }
    return v;
  }
  has(k: string): boolean { return this.map.has(k); }
  set(k: string, b: AudioBuffer): void {
    const old = this.map.get(k);
    if (old) { this.bytes -= BufferCache.size(old); this.map.delete(k); }
    this.map.set(k, b);
    this.bytes += BufferCache.size(b);
    for (const key of Array.from(this.map.keys())) {
      if (this.bytes <= this.budget || this.map.size <= 1) break;
      if (key === k) continue;
      const v = this.map.get(key) as AudioBuffer;
      this.bytes -= BufferCache.size(v);
      this.map.delete(key);
    }
  }
  clear(): void { this.map.clear(); this.bytes = 0; }
  get count(): number { return this.map.size; }
}
