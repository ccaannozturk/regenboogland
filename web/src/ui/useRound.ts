import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { findGame } from '@/core/gameRegistry';
import { recordResults } from '@/core/mastery';
import { addTime } from '@/core/rewards';
import { finishRound, type RoundSummary } from '@/core/rounds';
import { rng as sharedRng, type Rng } from '@/core/rng';
import { pickFresh } from '@/core/variety';
import type { GameProps, IslandId, ItemResult } from '@/core/types';

export type Phase = 'ask' | 'nudge' | 'reveal' | 'success' | 'done';

/** Active spoken line from useRound; replaced on every question, nudge, reveal, replay, success, done, exit or unmount. */
export interface RoundSpeech {
  /** Monotonic id of the latest speech (incremented whenever speech changes or is cancelled). */
  id: number;
  /** What started this speech. */
  kind: 'ask' | 'nudge' | 'reveal' | 'say' | 'success' | 'done' | 'none';
  /** Resolves when the speech ends (immediately if there is no clip, no TTS, env.mute, or env.fast). */
  done: Promise<void>;
  /** True while this speech is still the active one (not cut off by a newer speech, answer, replay, exit or unmount). */
  live(): boolean;
}

/** One question. `q` is your own data for rendering. */
export interface RoundItem<Q> {
  /** mastery item id, e.g. 'gr:m' or 'word:kat' */
  item: string;
  /** mastery skill, e.g. 'hear' */
  skill: string;
  q: Q;
  /** audio ids spoken at the start and again by the replay button, e.g. ['v/letters.soundhunt.ask', 'ph/m'] */
  say?: string[];
  /** key of the right answer; used to make it glow after the second miss (ChoiceGrid sets it automatically) */
  rightKey?: string;
}

export interface MakeCtx {
  rng: Rng;
  level: number;
  index: number;
  total: number;
  /** items of earlier questions this round */
  taken: RoundItem<unknown>[];
  /** the focus item the daily trip asked for at this index (cycles), or undefined */
  focus(i?: number): string | undefined;
  /** Pick a candidate not used in `form` this session (see core/variety) */
  fresh<T>(cands: readonly T[], form: string, id: (t: T) => string): T;
}

export interface UseRoundOpts<Q> {
  gameId: string;
  rounds: number;
  level: number;
  focusItems?: string[];
  island?: IslandId;
  onDone: GameProps['onDone'];
  onExit?: () => void;
  /** build question number i (0-based). Called once per question, in order. */
  make(ctx: MakeCtx): RoundItem<Q>;
  /** spoken once before the first question (e.g. ['v/letters.soundhunt.intro']) */
  intro?: string[];
}

export interface RoundApi<Q> {
  index: number;
  total: number;
  cur: RoundItem<Q>;
  q: Q;
  phase: Phase;
  /** true while taps must be ignored (success / nudge animation, round finished) */
  locked: boolean;
  misses: number;
  /** keys tapped wrong for this question (dim them) */
  wrongKeys: string[];
  results: ItemResult[];
  summary: RoundSummary | null;
  /** correct answer shown glowing? Use for custom answer elements: `r.glowing(key)` */
  glowing(key: string): boolean;
  /**
   * Report an answer. `key` identifies the tapped option (to dim wrong ones).
   * `say` is the audio id of the option the child tapped; it is spoken first, then the coach line.
   * Returns what happened, or `'ignored'` if locked, finished, or unmounted.
   */
  answer(ok: boolean, key?: string, say?: string): 'success' | 'nudge' | 'reveal' | 'ignored';
  /** Replay the instruction. */
  replay(): void;
  /** Frame buttons */
  exit(): void;
  finish(): void;
  /** register the right answer key for glow (ChoiceGrid does it) */
  setRightKey(k: string): void;
  rightKey: string | undefined;
  /** latest spoken prompt from useRound (replaced on every question, nudge, reveal, replay, answer, exit and unmount) */
  speech: RoundSpeech;
  /** set by the game to tell the frame what to look like: 'think' etc. is automatic; this is for extra reactions */
  mood: 'idle' | 'happy' | 'think' | 'cheer';
}

/**
 * Item flow for one round (PLAN rule 3, "mistakes help"):
 *  ask -> wrong: nudge (soft sound, "luister nog eens", instruction again) -> wrong again: reveal (right answer glows, must be tapped)
 *  -> right: success (cheer) -> next item. Every item ends in success. No lives, no timers.
 * Mastery result per item: first try = ok; second try = ok+hinted; revealed = not ok + hinted.
 * The frame saves everything (mastery, stars, level, time) when the last item is done: games never write to the store.
 */
export function useRound<Q>(o: UseRoundOpts<Q>): RoundApi<Q> {
  const total = Math.max(1, o.rounds);
  const rng = sharedRng();
  const takenRef = useRef<RoundItem<unknown>[]>([]);
  const mk = (i: number): RoundItem<Q> => {
    const ctx: MakeCtx = {
      rng, level: o.level, index: i, total, taken: takenRef.current,
      focus: (k) => { const f = o.focusItems; return f && f.length ? f[(k ?? i) % f.length] : undefined; },
      fresh: (c, form, id) => pickFresh(c, form, id, rng),
    };
    const it = o.make(ctx);
    takenRef.current.push(it as RoundItem<unknown>);
    return it;
  };
  const [cur, setCur] = useState<RoundItem<Q>>(() => mk(0));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('ask');
  const [misses, setMisses] = useState(0);
  const [wrongKeys, setWrongKeys] = useState<string[]>([]);
  const [results, setResults] = useState<ItemResult[]>([]);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [mood, setMood] = useState<RoundApi<Q>['mood']>('idle');
  const rightKeyRef = useRef<string | undefined>(cur.rightKey);
  const [, force] = useState(0);
  const st = useRef({ phase: 'ask' as Phase, misses: 0, startAt: Date.now(), roundStart: Date.now(), results: [] as ItemResult[], finished: false, alive: true, index: 0, cur });
  st.current.cur = cur;
  const lockedRef = useRef(false);
  const cheer = useRef(0);
  const speechSeq = useRef(0);
  const speechRef = useRef<RoundSpeech>({ id: 0, kind: 'none', done: Promise.resolve(), live: () => false });
  const [, setSpeechTick] = useState(0);

  const setP = (p: Phase): void => { st.current.phase = p; setPhase(p); };

  const stopSpeech = (): void => {
    speechSeq.current += 1;
    speechRef.current = { id: speechSeq.current, kind: 'none', done: Promise.resolve(), live: () => false };
    audio.stop();
  };

  const beginSpeech = (kind: RoundSpeech['kind'], ids: string[], delayMs = 0): Promise<void> => {
    const id = ++speechSeq.current;
    if (ids.length || delayMs > 0 || kind === 'success' || kind === 'done' || kind === 'none') {
      audio.stop();
    }
    const done = (async (): Promise<void> => {
      if (delayMs > 0) {
        await wait(delayMs);
        if (!st.current.alive || speechSeq.current !== id) return;
        if (kind === 'nudge') {
          if (st.current.phase !== 'nudge') return;
          setP('ask');
        }
      }
      if (!st.current.alive || speechSeq.current !== id) return;
      if (ids.length) await audio.playAll(ids);
    })();
    speechRef.current = {
      id,
      kind,
      done,
      live: () => st.current.alive && speechSeq.current === id,
    };
    setSpeechTick(id);
    return done;
  };

  const speakItem = useCallback((withIntro: boolean) => {
    if (!st.current.alive || st.current.phase === 'done' || st.current.phase === 'success') return;
    if (st.current.phase === 'nudge') setP('ask');
    const say = st.current.cur.say || [];
    const ids = withIntro && o.intro ? o.intro.concat(say) : say;
    void beginSpeech('ask', ids);
    // decode the next question's clips while this one plays is the game's job via audio.prefetch
  }, []);

  // ask at each new item
  useEffect(() => {
    st.current.startAt = Date.now();
    rightKeyRef.current = cur.rightKey;
    speakItem(index === 0);
  }, [index]);
  useEffect(() => {
    st.current.alive = true;
    return () => { st.current.alive = false; stopSpeech(); };
  }, []);

  const nextOrFinish = async (speech?: Promise<void>): Promise<void> => {
    if (env.fast) await wait(5);
    else if (speech) await Promise.race([Promise.all([wait(1100), speech]), wait(4000)]);
    else await wait(1100);
    if (!st.current.alive) return;
    const done = st.current.results.length >= total;
    if (done) {
      st.current.finished = true;
      const sum = finishRound(o.gameId, o.island || (findGame(o.gameId)?.island ?? 'letters'), o.level, findGame(o.gameId)?.levels ?? 1, st.current.results, Date.now() - st.current.roundStart);
      setSummary(sum);
      setMood('cheer');
      setP('done');
      audio.fx('fanfare');
      void beginSpeech('done', ['v/coach.done']);
      return;
    }
    const i = st.current.results.length;
    takenRef.current = takenRef.current; // keep
    const nxt = mk(i);
    st.current.index = i;
    st.current.misses = 0;
    lockedRef.current = false;
    setMisses(0); setWrongKeys([]); setMood('idle');
    setCur(nxt); setIndex(i); setP('ask');
  };

  const answer = (ok: boolean, key?: string, say?: string): 'success' | 'nudge' | 'reveal' | 'ignored' => {
    const s = st.current;
    if (!s.alive || lockedRef.current || s.phase === 'done' || s.phase === 'success') return 'ignored';
    if (ok) {
      lockedRef.current = true;
      const m = s.misses;
      const r: ItemResult = { item: s.cur.item, skill: s.cur.skill, ok: m < 2, hinted: m > 0, ms: Date.now() - s.startAt };
      s.results = s.results.concat(r);
      setResults(s.results);
      setP('success');
      setMood('cheer');
      audio.fx('success');
      cheer.current = (cheer.current + 1) % 6;
      const cheerId = 'v/coach.cheer' + (cheer.current + 1);
      const speech = beginSpeech('success', say ? [say, cheerId] : [cheerId]);
      void nextOrFinish(speech);
      return 'success';
    }
    s.misses += 1;
    setMisses(s.misses);
    if (key !== undefined) setWrongKeys((w) => (w.indexOf(key) < 0 ? w.concat(key) : w));
    // a short lock only stops one finger tap from counting twice; the child may answer while the voice is still talking
    const brief = (): void => {
      lockedRef.current = true;
      force((n) => n + 1);
      void wait(450).then(() => { lockedRef.current = false; if (st.current.alive) force((n) => n + 1); });
    };
    if (s.misses === 1) {
      setP('nudge');
      setMood('think');
      brief();
      audio.fx('nudge');
      const head = say ? [say, 'v/coach.nudge'] : ['v/coach.nudge'];
      void beginSpeech('nudge', head.concat(st.current.cur.say || []), 120);
      return 'nudge';
    }
    if (s.misses === 2) {
      setP('reveal');
      setMood('think');
      brief();
      audio.fx('nudge');
      void beginSpeech('reveal', say ? [say, 'v/coach.reveal'] : ['v/coach.reveal']);
      return 'reveal';
    }
    audio.fx('nudge');
    void beginSpeech('say', say ? [say] : []);
    force((n) => n + 1);
    return 'reveal';
  };

  const finish = (): void => {
    const sm = summary;
    if (!sm) return;
    stopSpeech();
    o.onDone({ stars: sm.stars, items: st.current.results });
  };
  const exit = (): void => {
    stopSpeech();
    const s = st.current;
    if (!s.finished && s.results.length) {
      recordResults(s.results);
      addTime(o.island || (findGame(o.gameId)?.island ?? 'letters'), Date.now() - s.roundStart);
    }
    s.finished = true;
    (o.onExit || (() => undefined))();
  };

  return {
    index, total, cur, q: cur.q, phase, misses, wrongKeys, results, summary, mood,
    locked: phase === 'success' || phase === 'done' || lockedRef.current,
    rightKey: rightKeyRef.current,
    setRightKey: (k) => { rightKeyRef.current = k; },
    speech: speechRef.current,
    glowing: (key) => (st.current.phase === 'reveal' || phase === 'reveal') && rightKeyRef.current === key,
    answer,
    replay: () => speakItem(false),
    exit, finish,
  };
}
