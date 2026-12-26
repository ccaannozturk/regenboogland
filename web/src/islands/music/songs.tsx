import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './music.css';
import { env } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { BigButton, GameFrame, Pic, useRound } from '@/ui';
import { ConnectButton, pressKey, useAutoplay, useNotes } from './common';
import { Piano } from './keys';
import type { KeyHint } from './keys';
import { layoutStaff, StaffView } from './staff';
import type { Mark } from './staff';
import { clock, playSequence, timeScale } from './synth';
import type { SeqHandle } from './synth';
import { keyRange, lineIndex, songById, songsAll, staffEvents, timeline, trackOf, totalBeats } from './songlogic';
import type { Hand, SongX, TNote } from './songlogic';
import { noteColour, whiteKeys, isBlack } from './theory';
import { pianoInput } from './input';

/**
 * music.songs (Liedjesboek): the songbook. Pick a song, then: listen (moving highlight and words), wait for me (waits for the right key),
 * or play along (falling notes, slow or normal tempo, nothing to fail). Right hand; eight songs also have an easy left hand.
 */
type Mode = 'listen' | 'wait' | 'slow' | 'normal';
const MODE_NAME: Record<Mode, string> = { listen: 'Luister', wait: 'Wacht op mij', slow: 'Speel mee, langzaam', normal: 'Speel mee' };
const MODE_SKILL: Record<Mode, string> = { listen: 'listen', wait: 'wait', slow: 'play', normal: 'play' };

export function recommendedMode(level: number): Mode { return level <= 1 ? 'listen' : level === 2 ? 'wait' : level === 3 ? 'slow' : 'normal'; }

function lyricLine(s: SongX, idx: number): { parts: { t: string; i: number; join: boolean }[] } {
  const li = lineIndex(s, idx);
  const parts: { t: string; i: number; join: boolean }[] = [];
  for (let i = li.from; i < li.to && i < s.notes.length; i++) {
    const t = s.notes[i].l || '';
    if (!t) continue;
    parts.push({ t: t.replace(/-$/, ''), i, join: /-$/.test(t) });
  }
  return { parts };
}

function Karaoke(p: { song: SongX; cur: number; tl: TNote[] }) {
  const { parts } = lyricLine(p.song, Math.max(0, p.cur));
  return (
    <div class="mu-karaoke" data-testid="karaoke" aria-live="off">
      {parts.map((x) => <span key={x.i} class={'mu-syl' + (x.i === p.cur ? ' is-now' : x.i < p.cur ? ' is-past' : '')}>{x.t}{x.join ? '' : ' '}</span>)}
    </div>
  );
}

interface RunProps { song: SongX; mode: Mode; hand: Hand; level: number; onFinish(): void }

function Run(p: RunProps) {
  const { song, mode, hand } = p;
  const notes = trackOf(song, hand);
  const tl = useMemo(() => timeline(notes), [song, hand]);
  const snd = useMemo(() => tl.filter((n) => !n.rest), [tl]);
  const range = useMemo(() => keyRange(notes), [song, hand]);
  const events = useMemo(() => staffEvents(notes), [song, hand]);
  const layout = useMemo(() => layoutStaff([{ events }], { clef: hand === 'lh' ? 'bass' : 'treble', key: song.key, beats: song.beats, pickup: song.pickup, timeSig: true, endBar: true, lyrics: true, coloured: p.level <= 2 }), [events, song, hand]);
  const spb = (60 / song.bpm) * timeScale();            // seconds per beat
  const [cur, setCur] = useState(-1);                   // index into tl
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [wi, setWi] = useState(0);                      // wait mode: index into snd
  const [wrongs, setWrongs] = useState(0);
  const [flash, setFlash] = useState<{ m: number; k: KeyHint } | null>(null);
  const [hits, setHits] = useState(0);
  const [count, setCount] = useState('');
  const seq = useRef<SeqHandle | null>(null);
  const finished = useRef(false);
  const doneRef = useRef(false);
  const hitFlags = useRef<boolean[]>([]);
  const t0 = useRef(0);
  const laneRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const fall = mode === 'slow' || mode === 'normal';
  const speed = mode === 'slow' ? 0.6 : 1;

  const finish = (): void => {
    if (finished.current) return;
    finished.current = true;
    doneRef.current = true;
    pianoInput.suppress(2500);
    p.onFinish();
  };

  // listen: the piano plays the song, the staff and the words follow
  useEffect(() => {
    alive.current = true;
    if (mode === 'listen') {
      const seqNotes = snd.map((n) => ({ midi: n.midi, at: n.beat * 60 / song.bpm, dur: Math.max(0.12, n.beats * 60 / song.bpm * 0.92), vel: 0.75 }));
      const total = totalBeats(notes) * 60 / song.bpm;
      pianoInput.suppress((total + 1) * 1000 * timeScale() + 1500);
      const h = playSequence(seqNotes, 'piano', {
        lead: 500,
        onNote: (k) => { const i = snd[k].i; setCur(i); setMarks((m) => { const o: Record<number, Mark> = {}; for (const key of Object.keys(m)) o[Number(key)] = 'done'; o[i] = 'now'; return o; }); },
      });
      seq.current = h;
      void h.done.then(() => { if (alive.current) { window.setTimeout(() => { if (alive.current) finish(); }, env.fast ? 20 : 600); } });
    }
    return () => { alive.current = false; if (seq.current) seq.current.stop(); };
  }, [mode, song, hand]);

  // wait for me
  useNotes((e) => {
    if (mode === 'wait') {
      if (wi >= snd.length) return;
      const want = snd[wi];
      if (e.midi === want.midi) {
        const nxt = wi + 1;
        setMarks((m) => { const o: Record<number, Mark> = {}; for (const k of Object.keys(m)) o[Number(k)] = 'done'; o[want.i] = 'done'; if (nxt < snd.length) o[snd[nxt].i] = 'next'; return o; });
        setCur(want.i);
        setWi(nxt);
        setWrongs(0);
        if (nxt >= snd.length) window.setTimeout(() => { if (alive.current) finish(); }, env.fast ? 20 : 700);
      } else {
        setWrongs((w) => w + 1);
        setFlash({ m: e.midi, k: 'wrong' });
        window.setTimeout(() => setFlash(null), 450);
      }
    } else if (fall && t0.current) {
      const tb = (clock.now() - t0.current) / (spb / speed);
      let best = -1, bd = 1e9;
      for (let k = 0; k < snd.length; k++) {
        if (hitFlags.current[k] || snd[k].midi !== e.midi) continue;
        const d = Math.abs(snd[k].beat - tb);
        if (d < bd) { bd = d; best = k; }
      }
      if (best >= 0 && bd <= (mode === 'slow' ? 0.9 : 0.7)) {
        hitFlags.current[best] = true;
        setHits((h) => h + 1);
        const el = laneRef.current && laneRef.current.children[best] as HTMLElement | undefined;
        if (el) el.classList.add('is-hit');
        setFlash({ m: e.midi, k: 'right' });
        window.setTimeout(() => setFlash(null), 300);
      }
    }
  });
  useEffect(() => {
    if (mode === 'wait' && snd.length) { setMarks({ [snd[0].i]: 'next' }); setCur(snd[0].i); }
  }, [mode, snd]);

  // play along: falling notes
  useEffect(() => {
    if (!fall) return;
    hitFlags.current = snd.map(() => false);
    const LOOK = 2.6; // seconds of look-ahead
    const total = totalBeats(notes) * spb / speed;
    t0.current = clock.now() + (env.fast ? 0.5 : 2.2) * (env.fast ? 1 : 1);
    pianoInput.suppress((total + 3) * 1000 + 1200);
    let id = 0;
    let lastCount = '';
    let lastCur = -2;
    const loop = (): void => {
      const lane = laneRef.current;
      const now = clock.now();
      const t = now - t0.current;
      const H = lane ? lane.clientHeight : 0;
      if (lane && H > 0) {
        const kids = lane.children;
        for (let k = 0; k < snd.length && k < kids.length; k++) {
          const el = kids[k] as HTMLElement;
          const s = snd[k].beat * spb / speed;
          const d = snd[k].beats * spb / speed;
          const bottom = H * (1 - (s - t) / LOOK);
          const top = bottom - (d / LOOK) * H;
          el.style.transform = 'translateY(' + top.toFixed(1) + 'px)';
          el.style.visibility = top > H || bottom < -4 ? 'hidden' : 'visible';
        }
      }
      const c = t < -1.5 ? '3' : t < -0.75 ? '2' : t < 0 ? '1' : '';
      if (c !== lastCount) { lastCount = c; setCount(c); }
      // the syllable that is being sung
      let ci = -1;
      for (let k = 0; k < tl.length; k++) { if (tl[k].beat * spb / speed <= t + 0.05) ci = tl[k].i; }
      if (ci !== lastCur) { lastCur = ci; setCur(ci); }
      if (t > total + 0.9) { finish(); return; }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [mode, song, hand]);

  const runAuto = async (): Promise<void> => {
    const t = Date.now();
    if (mode === 'wait') {
      for (let k = wi; k < snd.length; k++) { await pressKey(snd[k].midi, 20); await new Promise((r) => setTimeout(r, 25)); }
    } else if (fall) {
      while (!t0.current && Date.now() - t < 5000) await new Promise((r) => setTimeout(r, 20));
      for (let k = 0; k < snd.length; k++) {
        const at = t0.current + snd[k].beat * spb / speed;
        const ms = (at - clock.now()) * 1000;
        if (ms > 0) await new Promise((r) => setTimeout(r, ms));
        await pressKey(snd[k].midi, 10);
      }
    }
    while (!doneRef.current && Date.now() - t < 60000) await new Promise((r) => setTimeout(r, 30));
  };
  const runAutoRef = useRef(runAuto);
  runAutoRef.current = runAuto;
  useEffect(() => {
    const f = (): Promise<void> => runAutoRef.current();
    (window as unknown as { __runAuto?: () => Promise<void> }).__runAuto = f;
    return () => { const w = window as unknown as { __runAuto?: () => Promise<void> }; if (w.__runAuto === f) delete w.__runAuto; };
  }, []);

  const hints: Record<number, KeyHint> = {};
  if (mode === 'wait' && wi < snd.length && (p.level <= 3 || wrongs >= 2)) hints[snd[wi].midi] = 'glow';
  else if (mode === 'wait' && wi < snd.length && wrongs >= 1) hints[snd[wi].midi] = 'hint';
  if (mode === 'listen' && cur >= 0 && tl[cur] && !tl[cur].rest) hints[tl[cur].midi] = 'next';
  if (fall && t0.current) {
    // the key that is about to come
    const tb = (clock.now() - t0.current) / (spb / speed);
    for (let k = 0; k < snd.length; k++) { if (!hitFlags.current[k] && snd[k].beat >= tb - 0.3 && snd[k].beat <= tb + 1.2) { hints[snd[k].midi] = 'hint'; break; } }
  }
  if (flash) hints[flash.m] = flash.k;

  const nW = whiteKeys(range.lo, range.hi).length;
  const widthStyle = { width: 'min(calc(var(--u) * ' + (nW * 1.3).toFixed(2) + '), 100%)' };
  const whites = whiteKeys(range.lo, range.hi);
  const colX = (m: number): { left: number; w: number } => {
    const n = whites.length;
    if (!isBlack(m)) { const i = whites.indexOf(m); return { left: (i / n) * 100, w: 100 / n }; }
    const i = whites.indexOf(m - 1);
    return { left: ((i + 1) / n) * 100 - 30 / n, w: 60 / n };
  };

  return (
    <div class={'mu-songrun is-' + mode} data-testid="song-run" data-mode={mode}>
      {!fall ? (
        <div class="mu-songstaff"><StaffView layout={layout} fit="scroll" follow={cur >= 0 && tl[cur] ? tl[cur].beat : 0} marks={marks} label={song.title} testid="song-staff" /></div>
      ) : null}
      <Karaoke song={song} cur={cur} tl={tl} />
      {fall ? (
        <div class="mu-lane-wrap" style={widthStyle}>
          <div class="mu-lane" ref={laneRef} data-testid="lane">
            {snd.map((n, k) => {
              const c = colX(n.midi);
              return <div key={k} class="mu-fn" style={{ left: c.left + '%', width: c.w + '%', height: (n.beats * 100 / 2.6 * (spb / speed) / 1) + '%', background: noteColour(n.midi, song.key === 'F' ? 'flat' : 'sharp') }} />;
            })}
          </div>
          {count ? <div class="mu-count" aria-hidden="true">{count}</div> : null}
        </div>
      ) : null}
      <div class="mu-songkeys" style={widthStyle}>
        <Piano lo={range.lo} hi={range.hi} hints={hints} labels={false} coloured={p.level <= 2} pref={song.key === 'F' ? 'flat' : 'sharp'} tall={fall ? 1.9 : 2.1} />
      </div>
      {fall ? <div class="mu-score" aria-hidden="true">{hits} / {snd.length}</div> : null}
    </div>
  );
}

function SongCard(p: { s: SongX; onPick(): void; on: boolean }) {
  return (
    <button type="button" class={'mu-song' + (p.on ? ' is-on' : '')} data-song={p.s.id} data-testid={'song-' + p.s.id} onClick={p.onPick} aria-label={p.s.title}>
      <span class="mu-song-pic"><Pic id={p.s.pic || 'noot'} /></span>
      <span class="mu-song-title">{p.s.title}</span>
      <span class="mu-song-lv" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} class={i < Math.min(3, p.s.level) ? 'on' : ''} />)}</span>
    </button>
  );
}

function Songs(props: GameProps) {
  const all = useMemo(() => songsAll(), []);
  const focus = props.focusItems && props.focusItems[0] && props.focusItems[0].indexOf('song:') === 0 ? songById(props.focusItems[0].slice(5)) : undefined;
  const [song, setSong] = useState<SongX | null>(focus || null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [hand, setHand] = useState<Hand>('rh');
  const [page, setPage] = useState(0);
  const chosen = useRef<{ song: SongX | null; mode: Mode | null }>({ song: null, mode: null });
  chosen.current = { song, mode };
  const round = useRound<{ n: number }>({
    gameId: 'music.songs', rounds: 1, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: () => ({
      get item(): string { const s = chosen.current.song; return s ? 'song:' + s.id : 'song:' + (all[0] ? all[0].id : 'none'); },
      get skill(): string { const m = chosen.current.mode; return m ? MODE_SKILL[m] : 'listen'; },
      q: { n: 0 },
      say: ['v/music.songs.pick'],
    }),
  });
  const PER = 8;
  const pages = Math.max(1, Math.ceil(all.length / PER));
  const shelf = all.slice(page * PER, page * PER + PER);
  const rec = recommendedMode(props.level);

  useAutoplay(async () => {
    // the automatic player: first (easiest) song, the mode of the level
    if (!chosen.current.song) { const s = all[0]; if (!s) return; setSong(s); await new Promise((r) => setTimeout(r, 60)); }
    if (!chosen.current.mode) { setMode(rec); await new Promise((r) => setTimeout(r, 80)); }
    // the Run component registers its own autoplay after this
    await new Promise((r) => setTimeout(r, 120));
    const t = Date.now();
    const w = window as unknown as { __runAuto?: () => Promise<void> };
    while (!w.__runAuto && Date.now() - t < 3000) await new Promise((r) => setTimeout(r, 20));
    if (w.__runAuto) await w.__runAuto();
  }, [song, mode, round.index]);

  const start = (m: Mode): void => { setMode(m); };
  const back = (): void => { if (mode) { setMode(null); } else { setSong(null); } };

  let body;
  if (!song) {
    body = (
      <div class="mu-book" data-testid="songbook">
        <div class="mu-shelf">
          {shelf.map((s) => <SongCard key={s.id} s={s} on={false} onPick={() => setSong(s)} />)}
        </div>
        {pages > 1 ? (
          <div class="mu-pager">
            <BigButton kind="round" label="Vorige" disabled={page === 0} onClick={() => setPage(Math.max(0, page - 1))}>&lt;</BigButton>
            <span class="mu-pager-n">{page + 1} / {pages}</span>
            <BigButton kind="round" label="Volgende" disabled={page >= pages - 1} onClick={() => setPage(Math.min(pages - 1, page + 1))}>&gt;</BigButton>
          </div>
        ) : null}
      </div>
    );
  } else if (!mode) {
    const modes: Mode[] = ['listen', 'wait', 'slow', 'normal'];
    body = (
      <div class="mu-modes" data-testid="modes">
        <div class="mu-modes-head"><div class="mu-song-pic big"><Pic id={song.pic || 'noot'} /></div><div class="mu-modes-title">{song.title}</div></div>
        <div class="mu-modes-row">
          {modes.map((m) => (
            <button key={m} type="button" class={'mu-mode' + (m === rec ? ' is-rec' : '')} data-mode={m} data-testid={'mode-' + m} onClick={() => start(m)}>
              <span class="mu-mode-ico" aria-hidden="true">{m === 'listen' ? '\u266a' : m === 'wait' ? '\u23f8' : m === 'slow' ? '\u25b6' : '\u25b6\u25b6'}</span>
              <span class="mu-mode-name">{MODE_NAME[m]}</span>
            </button>
          ))}
        </div>
        {song.lh ? (
          <div class="mu-hands">
            <button type="button" class={'mu-hand' + (hand === 'rh' ? ' is-on' : '')} onClick={() => setHand('rh')} data-testid="hand-rh">Rechterhand</button>
            <button type="button" class={'mu-hand' + (hand === 'lh' ? ' is-on' : '')} onClick={() => setHand('lh')} data-testid="hand-lh">Linkerhand</button>
          </div>
        ) : null}
        <BigButton kind="secondary" size="s" label="Ander liedje" onClick={back}>Ander liedje</BigButton>
      </div>
    );
  } else {
    body = <Run key={song.id + mode + hand} song={song} mode={mode} hand={hand} level={props.level} onFinish={() => { round.answer(true); }} />;
  }

  return (
    <GameFrame round={round} title={song ? song.title : 'Liedjesboek'} theme="rb-bg-music">
      <div class={'mu-songs' + (song && mode ? ' has-back' : '')}>
        {body}
        <ConnectButton />
        {song && mode ? <button type="button" class="mu-back" aria-label="Terug naar het boek" data-testid="song-back" onClick={back}>{'\u2190'}</button> : null}
      </div>
    </GameFrame>
  );
}

export const songs: GameDef = {
  id: 'music.songs',
  island: 'music',
  title: 'Liedjesboek',
  icon: 'fluit',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => songsAll().map((s) => 'song:' + s.id),
  Component: Songs,
};
