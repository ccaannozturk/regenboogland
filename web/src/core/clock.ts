/** Injectable clock so tests can simulate 30 days. */
let offset = 0;
let fixed: number | null = null;
export function now(): number { return fixed !== null ? fixed : Date.now() + offset; }
export function setNow(ms: number | null): void { fixed = ms; }
export function advanceDays(n: number): void { if (fixed !== null) fixed += n * 86400000; else offset += n * 86400000; }
/** Local calendar day number (days since 1970 in local time). */
export function dayOf(ms: number = now()): number {
  const d = new Date(ms);
  return Math.floor((ms - d.getTimezoneOffset() * 60000) / 86400000);
}
export function today(): number { return dayOf(now()); }
export function dayKey(day: number): string {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
