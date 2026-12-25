import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './music.css';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { store, useStore } from '@/core/store';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import { ConnectButton, pressKey, useAutoplay } from './common';
import { clefOf, dumpTunes, loadTunes, MAX_TUNES, quantise, TUNE_BPM, TUNE_KEY } from './freelogic';
import type { RecNote, Tune } from './freelogic';
import { pianoInput } from './input';
import type { NoteEvent } from './input';
import { Piano } from './keys';
import { layoutStaff, StaffView } from './staff';
import type { Mark } from './staff';
import { INSTRUMENTS, playSequence } from './synth';
import type { InstrumentId, SeqHandle } from './synth';

/**
 * music.free (Muziek maken): free play with 4 instruments (piano, music box, marimba, flute),
 * record and play back a tune shown live on the staff, and save up to 12 tunes in store.data.flags.
 */
const MAX_REC_NOTES = 64;
const PIANO_LO = 60;
const PIANO_HI = 79;

function instPic(id: InstrumentId): string {
  const f = INSTRUMENTS.find((x) => x.id === id);
  return f ? f.pic : 'piano';
}

function FreePlay(props: GameProps) {
  const d = useStore();
  const round = useRound<{ n: number }>({
    gameId: 'music.free',
    rounds: 1,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/music.free.intro'],
    make: () => ({ item: 'music:free', skill: 'play', q: { n: 0 } }),
  });

  const tunes = useMemo(() => loadTunes(d.flags), [d.flags[TUNE_KEY]]);
  const [inst, setInst] = useState<InstrumentId>('piano');
  const [notes, setNotes] = useState<RecNote[]>([]);
  const [recording, setRecording] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playIdx, setPlayIdx] = useState(-1);
  const [showSaved, setShowSaved] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

  const recRef = useRef(false);
  const recStartRef = useRef(0);
  const pendingRef = useRef(new Map<number, number>());
  const notesRef = useRef<RecNote[]>([]);
  const seqRef = useRef<SeqHandle | null>(null);
  const noticeTimer = useRef(0);
  const alive = useRef(true);

  notesRef.current = notes;
  recRef.current = recording;

  useEffect(() => { pianoInput.instrument = inst; }, [inst]);

  useEffect(() => {
    alive.current = true;
    const off = pianoInput.on((e: NoteEvent) => {
      if (!recRef.current) return;
      const now = e.at || performance.now();
      if (e.on) {
        if (notesRef.current.length + pendingRef.current.size >= MAX_REC_NOTES) return;
        if (recStartRef.current === 0) recStartRef.current = now;
        pendingRef.current.set(e.midi, now);
      } else {
        const started = pendingRef.current.get(e.midi);
        if (started === undefined) return;
        pendingRef.current.delete(e.midi);
        const entry: RecNote = {
          m: e.midi,
          t: Math.max(0, Math.round(started - recStartRef.current)),
          d: Math.max(150, Math.round(now - started)),
        };
        const next = notesRef.current.concat(entry).slice(0, MAX_REC_NOTES);
        notesRef.current = next;
        if (alive.current) setNotes(next);
      }
    });
    return () => {
      alive.current = false;
      off();
      window.clearTimeout(noticeTimer.current);
      if (seqRef.current) seqRef.current.stop();
    };
  }, []);

  const flashNotice = (txt: string): void => {
    window.clearTimeout(noticeTimer.current);
    setNotice(txt);
    noticeTimer.current = window.setTimeout(() => { if (alive.current) setNotice(''); }, 1800);
  };

  const flushPending = (): RecNote[] => {
    const now = performance.now();
    const extra: RecNote[] = [];
    pendingRef.current.forEach((started, midi) => {
      extra.push({
        m: midi,
        t: Math.max(0, Math.round(started - recStartRef.current)),
        d: Math.max(180, Math.round(now - started)),
      });
    });
    pendingRef.current.clear();
    if (!extra.length) return notesRef.current;
    const next = notesRef.current.concat(extra).slice(0, MAX_REC_NOTES);
    notesRef.current = next;
    setNotes(next);
    return next;
  };

  const stopPlayback = (): void => {
    if (seqRef.current) { seqRef.current.stop(); seqRef.current = null; }
    setPlaying(false);
    setPlayIdx(-1);
  };

  const toggleRec = (): void => {
    stopPlayback();
    setShowSaved(false);
    if (recording) {
      flushPending();
      recRef.current = false;
      setRecording(false);
    } else {
      pendingRef.current.clear();
      recStartRef.current = 0;
      notesRef.current = [];
      setNotes([]);
      setSelectedId('');
      recRef.current = true;
      setRecording(true);
    }
  };

  const playTune = (list: RecNote[], useInst: InstrumentId): void => {
    stopPlayback();
    if (!list.length) return;
    if (recording) { flushPending(); setRecording(false); }
    const sorted = list.slice().sort((a, b) => a.t - b.t);
    const seqNotes = sorted.map((n) => ({
      midi: n.m,
      at: n.t / 1000,
      dur: Math.max(0.18, n.d / 1000),
      vel: 0.8,
    }));
    const endSec = seqNotes.reduce((acc, n) => Math.max(acc, n.at + n.dur), 0);
    pianoInput.suppress(endSec * 1000 + 600);
    setPlaying(true);
    setPlayIdx(0);
    const h = playSequence(seqNotes, useInst, {
      lead: 80,
      onNote: (i) => { if (alive.current) setPlayIdx(i); },
    });
    seqRef.current = h;
    void h.done.then(() => {
      if (alive.current && seqRef.current === h) {
        seqRef.current = null;
        setPlaying(false);
        setPlayIdx(-1);
      }
    });
  };

  const saveTune = (): void => {
    const list = recording ? flushPending() : notesRef.current;
    if (recording) setRecording(false);
    if (!list.length) return;
    if (tunes.length >= MAX_TUNES) {
      flashNotice('Vol (12/12)');
      void audio.play('v/music.free.full');
      return;
    }
    const id = 't-' + Date.now() + '-' + tunes.length;
    const item: Tune = { id, at: Date.now(), inst, bpm: TUNE_BPM, notes: list.slice() };
    const next = [item].concat(tunes).slice(0, MAX_TUNES);
    store.update((s) => { s.flags[TUNE_KEY] = dumpTunes(next); });
    setSelectedId(id);
    flashNotice('Bewaard!');
    void audio.play('v/music.free.saved');
  };

  const deleteTune = (id: string): void => {
    const next = tunes.filter((t) => t.id !== id);
    store.update((s) => { s.flags[TUNE_KEY] = dumpTunes(next); });
    if (selectedId === id) setSelectedId('');
  };

  const openTune = (t: Tune): void => {
    stopPlayback();
    setRecording(false);
    setInst(t.inst);
    setSelectedId(t.id);
    notesRef.current = t.notes.slice();
    setNotes(t.notes.slice());
    setShowSaved(false);
    playTune(t.notes, t.inst);
  };

  const clearTune = (): void => {
    stopPlayback();
    pendingRef.current.clear();
    recStartRef.current = 0;
    notesRef.current = [];
    setNotes([]);
    setSelectedId('');
    setRecording(false);
  };

  const quant = useMemo(() => quantise(notes, TUNE_BPM), [notes]);
  const clef = useMemo(() => clefOf(notes), [notes]);
  const layout = useMemo(
    () => layoutStaff(
      [{ events: quant.events.length ? quant.events : [{ rest: true, beats: 4 }] }],
      { clef, beats: 4, coloured: true, tail: 1.4 },
    ),
    [quant, clef],
  );
  const marks: Record<number, Mark> = {};
  if (playIdx >= 0) {
    quant.starts.forEach((ni, ei) => { if (ni === playIdx) marks[ei] = 'now'; });
  }
  const follow = useMemo(() => {
    if (playIdx >= 0) {
      const idx = quant.starts.indexOf(playIdx);
      if (idx >= 0) return layout.placed.find((p) => p.idx === idx)?.start || 0;
    }
    const last = layout.placed[layout.placed.length - 1];
    return last ? last.start : 0;
  }, [playIdx, quant, layout]);

  useAutoplay(async () => {
    if (!recRef.current) {
      pendingRef.current.clear();
      recStartRef.current = 0;
      recRef.current = true;
      setRecording(true);
      await wait(30);
    }
    await pressKey(60, 25);
    await pressKey(64, 25);
    await pressKey(67, 25);
    flushPending();
    recRef.current = false;
    setRecording(false);
    await wait(30);
    round.answer(true);
  }, [round.index]);

  const finish = (): void => {
    stopPlayback();
    if (recording) { flushPending(); setRecording(false); }
    round.answer(true);
  };

  return (
    <GameFrame round={round} title="Muziek maken" theme="rb-bg-music">
      <div class="mu-free" data-recording={recording ? '1' : '0'} data-saved={tunes.length}>
        <div class="mu-free-insts" role="group" aria-label="Instrumenten">
          {INSTRUMENTS.map((x) => (
            <button
              key={x.id}
              type="button"
              class={'mu-inst' + (inst === x.id ? ' is-on' : '')}
              aria-label={x.name}
              data-inst={x.id}
              onClick={() => setInst(x.id)}
            >
              <span class="mu-inst-pic"><Pic id={x.pic} /></span>
              <span class="mu-inst-name">{x.name}</span>
            </button>
          ))}
        </div>

        {showSaved ? (
          <div class="mu-saved" data-testid="saved-tunes">
            <div class="mu-saved-grid">
              {tunes.length === 0 ? (
                <div class="mu-saved-empty">Nog geen liedjes</div>
              ) : tunes.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  class={'mu-saved-item' + (selectedId === t.id ? ' is-on' : '')}
                  aria-label={'Liedje ' + (i + 1)}
                  onClick={() => openTune(t)}
                >
                  <span class="mu-saved-pic"><Pic id={instPic(t.inst)} /></span>
                  <span class="mu-saved-txt">{i + 1} · {t.notes.length}</span>
                </button>
              ))}
            </div>
            <div class="mu-saved-bar">
              {selectedId ? (
                <button type="button" class="mu-ctrl is-del" onClick={() => deleteTune(selectedId)} aria-label="Verwijder">Wis</button>
              ) : null}
              <button type="button" class="mu-ctrl" onClick={() => setShowSaved(false)} aria-label="Terug">Terug</button>
            </div>
          </div>
        ) : (
          <div class="mu-free-main">
            <div class="mu-free-staff">
              <StaffView layout={layout} fit="scroll" follow={follow} marks={marks} label="Jouw melodie" testid="free-staff" />
              {notice ? <div class="mu-free-notice" role="status">{notice}</div> : null}
            </div>
            <div class="mu-free-ctrls" role="group" aria-label="Bediening">
              <button
                type="button"
                class={'mu-ctrl is-rec' + (recording ? ' is-on' : '')}
                data-testid="free-rec"
                aria-label={recording ? 'Stop opnemen' : 'Opnemen'}
                onClick={toggleRec}
              >
                {recording ? 'Stop' : 'Opnemen'}
              </button>
              <button
                type="button"
                class={'mu-ctrl is-play' + (playing ? ' is-on' : '')}
                data-testid="free-play"
                aria-label={playing ? 'Stop' : 'Speel af'}
                disabled={!notes.length && !playing}
                onClick={() => (playing ? stopPlayback() : playTune(notes, inst))}
              >
                {playing ? 'Stop' : 'Speel'}
              </button>
              <button
                type="button"
                class="mu-ctrl is-save"
                data-testid="free-save"
                aria-label="Bewaar"
                disabled={!notes.length}
                onClick={saveTune}
              >
                Bewaar
              </button>
              <button
                type="button"
                class="mu-ctrl"
                data-testid="free-clear"
                aria-label="Nieuw"
                disabled={!notes.length && !recording}
                onClick={clearTune}
              >
                Nieuw
              </button>
              <button
                type="button"
                class="mu-ctrl"
                data-testid="free-list"
                aria-label="Bewaard"
                onClick={() => setShowSaved(true)}
              >
                {tunes.length}/{MAX_TUNES}
              </button>
              <button
                type="button"
                class="mu-ctrl is-done"
                data-testid="free-done"
                aria-label="Klaar"
                onClick={finish}
              >
                Klaar
              </button>
            </div>
          </div>
        )}

        <div class="mu-keys-wrap">
          <Piano lo={PIANO_LO} hi={PIANO_HI} coloured={true} labels={true} instrument={inst} tall={2.05} />
        </div>
        <ConnectButton />
      </div>
    </GameFrame>
  );
}

export const free: GameDef = {
  id: 'music.free',
  island: 'music',
  title: 'Muziek maken',
  icon: 'xylofoon',
  levels: 1,
  isOpen: () => true,
  itemsFor: () => ['music:free'],
  Component: FreePlay,
};
