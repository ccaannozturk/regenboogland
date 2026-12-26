import type { Book, Curriculum, Sentence, Song, VoiceLine, Word } from './types';

/** All JSON under /content is bundled. Every accessor copes with missing or empty files. */
const modules = import.meta.glob('../../../content/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

interface Store {
  words: Word[];
  sentences: Sentence[];
  books: Book[];
  songs: Song[];
  lines: VoiceLine[];
  curriculum: Curriculum;
  credits: unknown;
  files: Record<string, unknown>;
}

const DEFAULT_CURRICULUM: Curriculum = {
  groups: [
    { id: 0, name: 'Start', graphemes: ['i', 'k', 'm', 's'] },
    { id: 1, name: 'Groep 1', graphemes: ['p', 'aa', 'r', 'e', 'v'] },
  ],
  openShare: 0.75,
  openBox: 2,
  sight: ['de', 'het', 'een', 'en', 'is', 'ik', 'in', 'op', 'van', 'zij', 'hij', 'wij', 'je'],
  lookAlike: [['b', 'd'], ['p', 'q'], ['m', 'n']],
};

function arr<T>(x: unknown): T[] {
  return Array.isArray(x) ? (x as T[]) : [];
}

function load(files: Record<string, unknown>): Store {
  const byName = (name: string): unknown => {
    for (const k of Object.keys(files)) if (k.endsWith('/content/' + name) || k === name) return files[k];
    return undefined;
  };
  const inDir = (dir: string): unknown[] => {
    const out: unknown[] = [];
    for (const k of Object.keys(files).sort()) if (k.indexOf('/content/' + dir + '/') >= 0 || k.indexOf(dir + '/') === 0) out.push(files[k]);
    return out;
  };
  const lines: VoiceLine[] = arr<VoiceLine>(byName('voice-lines.json'));
  for (const f of inDir('voice-lines')) lines.push(...arr<VoiceLine>(f));
  const books: Book[] = [];
  for (const f of inDir('books')) {
    if (Array.isArray(f)) books.push(...(f as Book[]));
    else if (f && typeof f === 'object') books.push(f as Book);
  }
  const songs: Song[] = [];
  for (const f of inDir('songs')) {
    if (Array.isArray(f)) songs.push(...(f as Song[]));
    else if (f && typeof f === 'object') songs.push(f as Song);
  }
  const cur = byName('curriculum.json') as Curriculum | undefined;
  const wd = byName('words.json');
  const words = arr<Word>(Array.isArray(wd) ? wd : (wd as { words?: Word[] } | undefined)?.words);
  return {
    words: words.filter((w) => w && typeof w.w === 'string' && Array.isArray(w.g)),
    sentences: arr<Sentence>(byName('sentences.json')),
    books,
    songs,
    lines,
    curriculum: cur && Array.isArray(cur.groups) ? { ...DEFAULT_CURRICULUM, ...cur } : DEFAULT_CURRICULUM,
    credits: byName('credits.json'),
    files,
  };
}

let store: Store = load(modules);
// Test hook: Playwright injects window.__fixtureContent = { words: [...] } before the page starts.
{
  const fx = typeof window !== 'undefined' ? (window as unknown as { __fixtureContent?: { words?: Word[] } }).__fixtureContent : undefined;
  if (fx) store = { ...store, words: fx.words ?? [] };
}
let wordIndex: Map<string, Word> | null = null;
let lineIndex: Map<string, VoiceLine> | null = null;

/** Replace content (tests, e2e fixtures). Pass only what you want; everything else becomes empty. */
export function setContent(p: { words?: Word[]; sentences?: Sentence[]; books?: Book[]; songs?: Song[]; lines?: VoiceLine[]; curriculum?: Curriculum }): void {
  store = {
    words: p.words ?? [],
    sentences: p.sentences ?? [],
    books: p.books ?? [],
    songs: p.songs ?? [],
    lines: p.lines ?? [],
    curriculum: p.curriculum ?? store.curriculum,
    credits: undefined,
    files: {},
  };
  wordIndex = null;
  lineIndex = null;
}
export function resetContent(): void {
  store = load(modules);
  wordIndex = null;
  lineIndex = null;
}

export const content = {
  words: (): Word[] => store.words,
  sentences: (): Sentence[] => store.sentences,
  books: (): Book[] => store.books,
  songs: (): Song[] => store.songs,
  voiceLines: (): VoiceLine[] => store.lines,
  curriculum: (): Curriculum => store.curriculum,
  credits: (): unknown => store.credits,
  word(w: string): Word | undefined {
    if (!wordIndex) { wordIndex = new Map(); for (const x of store.words) wordIndex.set(x.w, x); }
    return wordIndex.get(w);
  },
  line(id: string): VoiceLine | undefined {
    if (!lineIndex) { lineIndex = new Map(); for (const x of store.lines) lineIndex.set(x.id, x); }
    return lineIndex.get(id);
  },
  /** Any other JSON file below /content by relative path, e.g. 'strokes.json'. */
  file(rel: string): unknown {
    for (const k of Object.keys(store.files)) if (k.endsWith('/content/' + rel)) return store.files[k];
    return undefined;
  },
};
