import type { FunctionComponent } from 'preact';

export type IslandId = 'letters' | 'writing' | 'reading' | 'music' | 'numbers' | 'words';
export const ISLAND_IDS: IslandId[] = ['letters', 'writing', 'reading', 'music', 'numbers', 'words'];

/** Read-only view on the child's progress that games use to decide what is open. See core/progress.ts. */
export interface ProgressView {
  /** Child's first name (setting). */
  name: string;
  /** True when a parent opened everything (or ?open=all in tests). */
  openAll: boolean;
  /** Highest letter group that is open (0 = Start). */
  openGroup: number;
  isGroupOpen(group: number): boolean;
  /** All graphemes of open groups, in curriculum order. */
  graphemes(): string[];
  isGraphemeOpen(g: string): boolean;
  /** True when every grapheme of the word is open. */
  canUseWord(w: Word): boolean;
  /** Leitner box 0..5 of one item/skill (0 when never seen). */
  box(item: string, skill: string): number;
  /** Highest box over all skills of an item. */
  bestBox(item: string): number;
  /** Times this item/skill was answered (any result). */
  seen(item: string, skill?: string): number;
  /** "Known" = box >= 4 and right on two different days. */
  isKnown(item: string, skill?: string): boolean;
  /** Items from the list that are due now (box 0 / never seen first), most overdue first. */
  due(items: string[], skill?: string): string[];
  /** Stars the child currently owns. */
  stars: number;
  /** Level the child is on for a game (1-based). */
  levelOf(gameId: string): number;
  /** Times a game was played to the end. */
  plays(gameId: string): number;
  /** Total number of mastery items in box >= 3 for a prefix, e.g. 'word:' */
  countAtLeast(prefix: string, box: number): number;
  /** Items from the list never answered yet. */
  unseen(items: string[], skill?: string): string[];
}

export interface ItemResult {
  item: string;
  skill: string;
  ok: boolean;
  hinted: boolean;
  ms: number;
}

export interface GameProps {
  level: number;
  focusItems?: string[];
  rounds: number;
  onExit(): void;
  onDone(r: { stars: 1 | 2 | 3; items: ItemResult[] }): void;
}

export interface GameDef {
  id: string;
  island: IslandId;
  title: string;
  icon: string;
  levels: number;
  isOpen(p: ProgressView): boolean;
  itemsFor(p: ProgressView): string[];
  Component: FunctionComponent<GameProps>;
  /** optional, Dutch: what opens this game; shown on the soft locked card on the island, e.g. 'Leer eerst de letters van groep 1' */
  unlockHint?: string;
}

export interface IslandDef {
  id: IslandId;
  games: GameDef[];
}

/* ---------- content ---------- */
export interface Word {
  w: string;
  g: string[];
  syl: string[];
  pic: string;
  art?: 'de' | 'het';
  theme: string[];
  group: number;
  rhyme?: string;
}
export interface Sentence { id: string; t: string; group: number; pic?: string; wrongPics?: string[] }
export interface BookPage { t: string; pics?: string[]; scene?: string }
export interface BookQuestion { q: string; right: string; wrong: string[] }
export interface Book { id: string; title: string; group: number; cover: string; pages: BookPage[]; questions?: BookQuestion[] }
export interface SongNote { m: number; d: number; l?: string }
export interface Song { id: string; title: string; bpm: number; beats: number; level: number; key: string; source: string; notes: SongNote[] }
export interface VoiceLine { id: string; text: string }
export interface LetterGroup { id: number; name: string; graphemes: string[] }
export interface Curriculum {
  groups: LetterGroup[];
  /** share of graphemes that must reach `openBox` for the next group to open */
  openShare: number;
  openBox: number;
  sight: string[];
  /** letters that look alike (for look-alike distractors) */
  lookAlike: string[][];
}

/* ---------- save data ---------- */
export interface MasteryEntry {
  box: number;
  /** day number (local) when it is due again */
  due: number;
  last: number;
  seen: number;
  right: number;
  wrong: number;
  hinted: number;
  /** distinct local days with a right-without-hint answer (last 6) */
  days: number[];
  ms: number;
}
export interface Settings {
  sessionMin: number;
  letterOrder: 'class' | 'alpha';
  openAll: boolean;
  noteNames: 'abc' | 'doremi';
  musicVol: number;
  voiceVol: number;
  effectsVol: number;
  reducedMotion: boolean;
  leftHanded: boolean;
  recording: boolean;
  midi: boolean;
}
export interface SaveData {
  v: number;
  savedAt: number;
  profile: { name: string; welcomed: boolean; birthday: string };
  settings: Settings;
  openedGroups: number[];
  mastery: Record<string, MasteryEntry>;
  /** minutes played per local day per island (ms) */
  time: Record<string, Partial<Record<IslandId | 'trip', number>>>;
  stars: number;
  starsTotal: number;
  gems: number;
  gameState: Record<string, { level: number; plays: number; best: number }>;
  rewards: {
    owned: string[];
    worn: Record<string, string>;
    colour: string;
    unicorns: { id: string; name: string; day: number }[];
    garden: { id: string; x: number; y: number; s: number }[];
    stickers: string[];
    rainbow: number;
    pendingUnicorn: boolean;
    milestones: string[];
  };
  trip: { day: number; stop: number; done: boolean; stops: TripStop[] };
  flags: Record<string, number | string | boolean>;
}
export interface TripStop {
  kind: 'easy' | 'new' | 'review' | 'write' | 'read' | 'play' | 'reward';
  gameId: string;
  level: number;
  focusItems: string[];
  rounds: number;
  done?: boolean;
}
