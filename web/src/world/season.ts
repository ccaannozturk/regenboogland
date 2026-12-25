export type Season = 'sinterklaas' | 'christmas' | 'kingsday' | 'birthday';

/** Seasonal touches by date. birthday is 'MM-DD' (optional, from the parent corner). */
export function seasonsFor(date: Date, birthday = ''): Season[] {
  const m = date.getMonth() + 1, d = date.getDate();
  const out: Season[] = [];
  const md = m * 100 + d;
  if (md >= 1115 && md <= 1205) out.push('sinterklaas');
  if (md >= 1220 || md <= 102) out.push('christmas');
  if (md >= 425 && md <= 428) out.push('kingsday');
  const b = /^(\d{2})-(\d{2})$/.exec(birthday);
  if (b) {
    const bm = Number(b[1]), bd = Number(b[2]);
    const t = new Date(date.getFullYear(), bm - 1, bd).getTime();
    const day = new Date(date.getFullYear(), m - 1, d).getTime();
    if (Math.abs(t - day) <= 2 * 86400000) out.push('birthday');
  }
  return out;
}
