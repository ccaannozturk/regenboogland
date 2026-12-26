import { dayKey, today } from '@/core/clock';
import { content } from '@/core/content';
import { allOpen, groups, openGroupIds, openGroupManually, setOpenAll } from '@/core/curriculum';
import { store, useStore } from '@/core/store';
import { ISLAND_IDS } from '@/core/types';
import type { IslandId, MasteryEntry } from '@/core/types';
import { ISLANDS_META } from '@/world/meta';

export function islandOfKey(key: string): IslandId {
  const at = key.lastIndexOf('@');
  const item = key.slice(0, at), skill = key.slice(at + 1);
  if (item.indexOf('gr:') === 0) return 'letters';
  if (item.indexOf('glyph:') === 0) return 'writing';
  if (item.indexOf('word:') === 0) return skill === 'mean' ? 'words' : skill === 'spell' ? 'writing' : 'reading';
  if (item.indexOf('phon:') === 0 || item.indexOf('book:') === 0) return 'reading';
  if (item.indexOf('note:') === 0 || item.indexOf('rhythm:') === 0 || item.indexOf('song:') === 0) return 'music';
  if (item.indexOf('num:') === 0) return 'numbers';
  return 'letters';
}

const SKILL_NL: Record<string, string> = { hear: 'horen', see: 'zien', write: 'schrijven', read: 'lezen', spell: 'spellen', mean: 'betekenis', listen: 'luisteren', play: 'spelen', count: 'tellen' };
const KIND_NL: Record<string, string> = { gr: 'letter', word: 'woord', glyph: 'letter schrijven', num: 'getal', phon: 'klank', book: 'boekje', note: 'noot', rhythm: 'ritme', song: 'liedje' };
export function labelOfKey(key: string): string {
  const at = key.lastIndexOf('@');
  const item = key.slice(0, at), skill = key.slice(at + 1);
  const [kind, ...rest] = item.split(':');
  const what = rest.join(':');
  const k = KIND_NL[kind] || kind;
  return k + ' ' + what.replace(/^(lower|upper|digit):/, '') + ' (' + (SKILL_NL[skill] || skill) + ')';
}

export interface IslandStat { id: IslandId; items: number; known: number; accuracy: number; ms: number }
export function islandStats(mastery: Record<string, MasteryEntry>, time: Record<string, Partial<Record<string, number>>>): IslandStat[] {
  const out: Record<string, { items: number; known: number; right: number; seen: number; ms: number }> = {};
  for (const i of ISLAND_IDS) out[i] = { items: 0, known: 0, right: 0, seen: 0, ms: 0 };
  for (const k of Object.keys(mastery)) {
    const e = mastery[k];
    const s = out[islandOfKey(k)];
    s.items++;
    if (e.box >= 4 && e.days.length >= 2) s.known++;
    s.right += e.right + e.hinted;
    s.seen += e.seen;
  }
  for (const day of Object.keys(time)) for (const i of ISLAND_IDS) out[i].ms += Number(time[day][i] || 0);
  return ISLAND_IDS.map((id) => ({ id, items: out[id].items, known: out[id].known, accuracy: out[id].seen ? Math.round((out[id].right / out[id].seen) * 100) : 0, ms: out[id].ms }));
}

export function troubleItems(mastery: Record<string, MasteryEntry>, n = 8): { key: string; wrong: number; seen: number }[] {
  return Object.keys(mastery).map((k) => ({ key: k, wrong: mastery[k].wrong, seen: mastery[k].seen }))
    .filter((x) => x.wrong >= 2 && x.wrong / Math.max(1, x.seen) >= 0.3)
    .sort((a, b) => b.wrong - a.wrong).slice(0, n);
}

function boxOf(g: string, skill: string): number { const e = store.data.mastery['gr:' + g + '@' + skill]; return e ? e.box : -1; }

export function Dashboard() {
  const d = useStore();
  const stats = islandStats(d.mastery, d.time);
  const trouble = troubleItems(d.mastery);
  const open = openGroupIds();
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => t - 6 + i);
  const mins = days.map((day) => { const o = d.time[String(day)] || {}; return Object.keys(o).filter((k) => k !== 'trip').reduce((n, k) => n + Number((o as Record<string, number>)[k] || 0), 0) / 60000; });
  const maxMin = Math.max(10, ...mins);
  return (
    <div class="rb-pt" data-testid="dashboard">
      <h3>Voortgang per eiland</h3>
      <div class="rb-islstats">
        {stats.map((s) => {
          const m = ISLANDS_META.find((x) => x.id === s.id);
          return (
            <div key={s.id} class="rb-islstat" data-testid={'stat-' + s.id} style={{ borderColor: m ? m.colour : '#ccc' }}>
              <b>{m ? m.name : s.id}</b>
              <span>{s.items} onderdelen geoefend</span>
              <span>{s.known} goed bekend</span>
              <span>{s.items ? s.accuracy + '% goed' : 'nog niet gespeeld'}</span>
              <span>{Math.round(s.ms / 60000)} min gespeeld</span>
            </div>
          );
        })}
      </div>
      <h3>Tijd gespeeld (laatste 7 dagen)</h3>
      <div class="rb-bars">
        {mins.map((m, i) => (
          <div key={i} class="rb-bar"><div class="rb-bar-fill" style={{ height: Math.max(2, (m / maxMin) * 100) + '%' }} /><span class="rb-bar-num">{Math.round(m)}</span><span class="rb-bar-day">{dayKey(days[i]).slice(8)}</span></div>
        ))}
      </div>
      <h3>Letters</h3>
      <div class="rb-lettable">
        {groups().filter((g) => open.indexOf(g.id) >= 0).map((g) => (
          <div key={g.id} class="rb-letrow"><span class="rb-letgroup">{g.name}</span>
            {g.graphemes.map((x) => {
              const h = boxOf(x, 'hear'), s = boxOf(x, 'see');
              const hot = trouble.some((q) => q.key.indexOf('gr:' + x + '@') === 0);
              return <span key={x} class={'rb-let' + (hot ? ' is-trouble' : '')} title={'horen ' + h + ', zien ' + s}><b>{x}</b><i class={'bx bx' + Math.max(h, s)} /></span>;
            })}
          </div>
        ))}
      </div>
      <h3>Lastige onderdelen</h3>
      {trouble.length === 0 ? <p class="rb-pt-note">Geen lastige onderdelen. Fijn!</p> : (
        <ul class="rb-trouble" data-testid="trouble">{trouble.map((x) => <li key={x.key}>{labelOfKey(x.key)}: {x.wrong}x fout van {x.seen}</li>)}</ul>
      )}
      <h3>Lettergroepen openen</h3>
      <label class="rb-row"><input type="checkbox" data-testid="open-all" checked={allOpen()} onChange={(e) => { setOpenAll((e.target as HTMLInputElement).checked); void store.flush(); }} /> Alles openen (alle letters en spellen)</label>
      <div class="rb-groups">
        {groups().map((g) => (
          <button key={g.id} type="button" class={'rb-gbtn' + (open.indexOf(g.id) >= 0 ? ' is-open' : '')} data-testid={'group-' + g.id} disabled={open.indexOf(g.id) >= 0} onClick={() => { openGroupManually(g.id); void store.flush(); }}>
            <b>{g.name}</b><span>{g.graphemes.join(' ')}</span><i>{open.indexOf(g.id) >= 0 ? 'open' : 'open maken'}</i>
          </button>
        ))}
      </div>
      <p class="rb-pt-note">De volgende groep gaat vanzelf open als de meeste klanken van de groep daarvoor twee keer goed gingen. {content.words().length} woorden in de app.</p>
    </div>
  );
}
