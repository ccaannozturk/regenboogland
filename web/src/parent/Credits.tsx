import { content } from '@/core/content';

interface Credit { what: string; name: string; author?: string; licence?: string; url?: string; note?: string }
const BASE: Credit[] = [
  { what: 'Voice', name: 'Piper Dutch voices (OHF voice datasets)', licence: 'CC0 datasets', note: 'Stemclips zijn offline vooraf gegenereerd; eigen opnames van ouders vervangen elke clip.' },
  { what: 'Piano', name: 'Salamander Grand Piano V3', author: 'Alexander Holm', licence: 'CC BY 3.0', url: 'https://archive.org/details/SalamanderGrandPianoV3', note: 'Mp3 renderings via the Tone.js project.' },
  { what: 'Fonts', name: 'Andika, Fredoka, Nunito', author: 'SIL International / Milena Brandolini, Vernon Adams / Jacques Le Bailly', licence: 'SIL Open Font License' },
  { what: 'Sound effects', name: 'Synthesised in the app & Kenney', licence: 'own / CC0' },
  { what: 'Songs', name: 'Traditional and classical songs', licence: 'public domain' },
  { what: 'Idea', name: 'GCompris', note: 'Used as inspiration for activity types only; no code was copied.' },
];

export function Credits() {
  const c = content.credits();
  const list: Credit[] = Array.isArray(c) ? (c as Credit[]).slice() : [];
  for (const b of BASE) if (!list.some((x) => x.name === b.name)) list.push(b);
  return (
    <div class="rb-pt" data-testid="credits">
      <h3>Dank aan</h3>
      <ul class="rb-credits">
        {list.map((x, i) => (
          <li key={i}><b>{x.what}: {x.name}</b>{x.author ? ' door ' + x.author : ''}{x.licence ? ' (' + x.licence + ')' : ''}{x.note ? <div class="rb-pt-note">{x.note}</div> : null}{x.url ? <div class="rb-pt-note">{x.url}</div> : null}</li>
        ))}
      </ul>
    </div>
  );
}
