import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { content } from '@/core/content';
import { env, wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { rng } from '@/core/rng';
import { store, useStore } from '@/core/store';
import { makeOptions } from '@/core/variety';
import type { Book, GameDef, GameProps, ProgressView } from '@/core/types';
import { GameFrame, PictureCard, Pic, useRound } from '@/ui';
import type { MakeCtx, RoundApi, RoundItem } from '@/ui';
import { BookView, groupColour } from './bookview';
import type { ReadMode } from './bookview';
import { groupOpen, wordOfPic } from './data';
import { Speaker, useAuto } from './common';
import './reading.css';

/** reading.library: the bookshelf, the picture books and the questions at the end. */
export interface LQ2 { recommended: string }

export function sortedBooks(): Book[] {
  return content.books().slice().sort((a, b) => a.group - b.group || (a.id < b.id ? -1 : 1));
}
export function bookOpen(p: ProgressView, b: Book): boolean { return groupOpen(p, b.group); }
/** Voice for a question: lines are cut around the child's name, which is spliced in as its own clip. */
export function questionParts(bookId: string, i: number, text: string): { ids: string[]; lines: { id: string; text: string }[] } {
  const base = 'reading.q.' + bookId + '.' + (i + 1);
  const parts = text.split('Mila');
  if (parts.length === 1) return { ids: ['v/' + base], lines: [{ id: base, text }] };
  const a = parts[0].trim(), b = parts.slice(1).join('Mila').trim();
  const ids: string[] = [], lines: { id: string; text: string }[] = [];
  if (a) { ids.push('v/' + base + 'a'); lines.push({ id: base + 'a', text: a }); }
  ids.push('@name');
  if (b) { ids.push('v/' + base + 'b'); lines.push({ id: base + 'b', text: b }); }
  return { ids, lines };
}

export function makeLibrary(p: ProgressView, ctx: MakeCtx): RoundItem<LQ2> {
  const books = sortedBooks();
  const open = books.filter((b) => bookOpen(p, b));
  const list = open.length ? open : books;
  let pick: Book | undefined;
  const f = ctx.focus();
  if (f && f.indexOf('book:') === 0) pick = books.find((b) => b.id === f.slice(5));
  if (!pick) {
    const unread = list.filter((b) => !isRead(p, b.id));
    pick = (unread.length ? unread : list)[0];
  }
  const id = pick ? pick.id : 'none';
  return { item: 'book:' + id, skill: 'read', q: { recommended: id }, say: ['v/reading.library.pick'] };
}

function isRead(p: ProgressView, id: string): boolean {
  return p.seen('book:' + id) > 0 || store.data.flags['rd.read.' + id] === true;
}
function isFav(id: string): boolean { return store.data.flags['rd.fav.' + id] === true; }

function CoverBtn(p: { book: Book; locked: boolean; read: boolean; fav: boolean; rec: boolean; onOpen(): void }) {
  const b = p.book;
  return (
    <button type="button" class={'rd-cv' + (p.locked ? ' is-locked' : '') + (p.rec ? ' is-rec' : '')} data-book={b.id} data-locked={p.locked ? '1' : '0'} aria-label={b.title} onClick={p.onOpen}
      style={{ background: 'linear-gradient(155deg,' + groupColour(b.group) + ' 0%, #ffffff 190%)' }}>
      <span class="rd-cv-spine" />
      <span class="rd-cv-pic"><Pic id={b.cover} /></span>
      <span class="rd-cv-title rb-read">{b.title}</span>
      {p.read ? <span class="rd-cv-badge is-read"><svg viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500" fill="none" stroke="#fff" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round" /></svg></span> : null}
      {p.fav ? <span class="rd-cv-badge is-fav"><svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12.500 3 9a4.600 4.600 0 0 1 9-1.400A4.600 4.600 0 0 1 21 9c0 3.500-2 6.500-9 11.500z" fill="#ff4f93" /></svg></span> : null}
      {p.locked ? <span class="rd-cv-lock"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.500" fill="#fff" /><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" /></svg></span> : null}
    </button>
  );
}

function Shelf(p: { recommended: string; onOpen(b: Book): void; p: ProgressView; round: RoundApi<unknown> }) {
  const d = useStore();
  void d;
  const books = sortedBooks();
  const groups = Array.from(new Set(books.map((b) => b.group))).sort((a, b) => a - b);
  const firstTab = (): string => {
    const rec = books.find((b) => b.id === p.recommended);
    return rec ? String(rec.group) : String(groups[0]);
  };
  const [tab, setTab] = useState<string>(firstTab);
  const [page, setPage] = useState(0);
  const list = tab === 'fav' ? books.filter((b) => isFav(b.id)) : books.filter((b) => String(b.group) === tab);
  const per = 10;
  const pages = Math.max(1, Math.ceil(list.length / per));
  const shown = list.slice(page * per, page * per + per);
  const rows: Book[][] = [shown.slice(0, 5), shown.slice(5, 10)].filter((r) => r.length);
  return (
    <div class="rd-shelf" data-testid="shelf">
      <div class="rd-tabs" role="tablist">
        {groups.map((g) => {
          const open = groupOpen(p.p, g);
          return (
            <button key={g} type="button" role="tab" class={'rd-tab' + (tab === String(g) ? ' is-on' : '') + (open ? '' : ' is-locked')} aria-label={'Boeken van groep ' + g} data-tab={g}
              style={{ background: tab === String(g) ? groupColour(g) : undefined, borderColor: groupColour(g) }} onClick={() => { setTab(String(g)); setPage(0); if (!open) audio.fx('nudge'); else audio.fx('tap'); }}>
              <span class="rb-read">{g}</span>
              {open ? null : <svg viewBox="0 0 24 24" class="rd-tab-lock"><rect x="6" y="11" width="12" height="9" rx="2" fill="#6c5d9b" /><path d="M9 11V8.500a3 3 0 0 1 6 0V11" fill="none" stroke="#6c5d9b" stroke-width="2.200" /></svg>}
            </button>
          );
        })}
        <button type="button" role="tab" class={'rd-tab rd-tab-fav' + (tab === 'fav' ? ' is-on' : '')} aria-label="Lievelingsboeken" data-tab="fav" onClick={() => { setTab('fav'); setPage(0); audio.fx('tap'); }}>
          <svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12.500 3 9a4.600 4.600 0 0 1 9-1.400A4.600 4.600 0 0 1 21 9c0 3.500-2 6.500-9 11.500z" fill={tab === 'fav' ? '#fff' : '#ff4f93'} /></svg>
        </button>
      </div>
      <div class="rd-planks">
        {rows.length === 0 ? <div class="rd-empty"><svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12.500 3 9a4.600 4.600 0 0 1 9-1.400A4.600 4.600 0 0 1 21 9c0 3.500-2 6.500-9 11.500z" fill="#ffc3da" /></svg></div> : null}
        {rows.map((row, ri) => (
          <div key={ri} class="rd-row">
            <div class="rd-row-books">
              {row.map((b) => (
                <CoverBtn key={b.id} book={b} locked={!bookOpen(p.p, b)} read={isRead(p.p, b.id)} fav={isFav(b.id)} rec={b.id === p.recommended} onOpen={() => {
                  if (!bookOpen(p.p, b)) { audio.fx('nudge'); return; }
                  p.onOpen(b);
                }} />
              ))}
            </div>
            <div class="rd-plank" />
          </div>
        ))}
        {pages > 1 ? (
          <div class="rd-pager">
            <button type="button" class="rb-icon-btn" aria-label="Vorige" disabled={page === 0} onClick={() => setPage(page - 1)}><svg viewBox="0 0 24 24"><path d="M14.500 5.500 8 12l6.500 6.500" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
            <button type="button" class="rb-icon-btn" aria-label="Volgende" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><svg viewBox="0 0 24 24"><path d="M9.500 5.500 16 12l-6.500 6.500" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The questions at the end of a book: pictures to tap. */
function Quiz(p: { book: Book; round: RoundApi<unknown>; onBack(): void; sayRef: { current: () => void } }) {
  const qs = p.book.questions || [];
  const [i, setI] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [ok, setOk] = useState(false);
  const okRef = useRef(false);
  const missesRef = useRef(0);
  const lockRef = useRef(false);
  const lockTimer = useRef(0);
  const opts = useRef<{ key: string; right: boolean }[][]>([]);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; window.clearTimeout(lockTimer.current); p.round.cur.say = ['v/reading.library.pick']; }, []);
  const q = qs[i];
  if (!opts.current[i] && q) opts.current[i] = makeOptions(q.right, q.wrong.slice(0, 2), rng(), (x) => x).map((o) => ({ key: o.key, right: o.right }));
  const sayQ = (): void => { if (q) void audio.playAll(questionParts(p.book.id, i, q.q).ids); };
  p.sayRef.current = sayQ;
  useEffect(() => {
    okRef.current = false;
    missesRef.current = 0;
    lockRef.current = false;
    window.clearTimeout(lockTimer.current);
    setWrong([]); setMisses(0); setOk(false);
    p.round.cur.say = q ? questionParts(p.book.id, i, q.q).ids : ['v/reading.library.pick'];
    sayQ();
  }, [i]);
  const pick = (o: { key: string; right: boolean }): void => {
    if (okRef.current || lockRef.current || p.round.locked) return;
    const say = 'w/' + wordOfPic(o.key);
    if (!o.right) {
      const nextMiss = missesRef.current + 1;
      missesRef.current = nextMiss;
      lockRef.current = true;
      window.clearTimeout(lockTimer.current);
      lockTimer.current = window.setTimeout(() => { lockRef.current = false; }, 450);
      setWrong((w) => (w.indexOf(o.key) < 0 ? w.concat([o.key]) : w));
      setMisses(nextMiss);
      audio.fx('nudge');
      if (nextMiss === 1) void audio.playAll([say, 'v/coach.nudge']);
      else if (nextMiss === 2) void audio.playAll([say, 'v/coach.reveal']);
      else void audio.play(say);
      return;
    }
    okRef.current = true;
    setOk(true);
    if (i + 1 >= qs.length) {
      p.round.answer(true, undefined, say);
      return;
    }
    void audio.play(say);
    audio.fx('success');
    void wait(env.fast ? 5 : 1300).then(() => {
      if (!alive.current) return;
      setI(i + 1);
    });
  };
  if (!q) return null;
  const list = opts.current[i];
  return (
    <div class="rd-quiz">
      <div class="rd-quiz-q">
        <p class="rd-quiz-text rb-read" data-testid="question">{q.q}</p>
        <Speaker onTap={sayQ} />
      </div>
      <div class="rb-choices cols-3 rd-quiz-opts">
        {list.map((o) => {
          const isWrong = wrong.indexOf(o.key) >= 0 && !o.right;
          const glow = misses >= 2 && o.right && !ok;
          return <PictureCard key={o.key} pic={o.key} size="l" answer={o.right ? 'right' : 'wrong'} state={glow ? 'glow' : ok && o.right ? 'right' : isWrong ? 'dim' : 'idle'} onTap={() => pick(o)} />;
        })}
      </div>
      <div class="rd-quiz-dots" aria-hidden="true">{qs.map((_, k) => <i key={k} class={k === i ? 'is-now' : k < i ? 'is-past' : ''} />)}</div>
    </div>
  );
}

type View = 'shelf' | 'book' | 'quiz';

function Library(props: GameProps) {
  const p = getProgress();
  const d = useStore();
  const round = useRound<LQ2>({
    gameId: 'reading.library', rounds: 1, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => makeLibrary(getProgress(), ctx),
  });
  const focusBook = props.focusItems && props.focusItems.length && props.focusItems[0].indexOf('book:') === 0 ? sortedBooks().find((b) => b.id === props.focusItems![0].slice(5)) : undefined;
  const [view, setViewRaw] = useState<View>(focusBook ? 'book' : 'shelf');
  const [bookId, setBookId] = useState<string>(focusBook ? focusBook.id : '');
  const book = sortedBooks().find((b) => b.id === bookId);
  const finished = useRef(false);
  const viewRef = useRef<View>(view);
  const setView = (v: View): void => { viewRef.current = v; setViewRaw(v); };
  const mode: ReadMode = d.flags['rd.mode'] === 'self' ? 'self' : 'listen';
  const sayRef = useRef<() => void>(() => undefined);

  const open = (b: Book): void => {
    audio.stop();
    (round.cur as { item: string }).item = 'book:' + b.id;
    finished.current = false;
    setBookId(b.id);
    setView('book');
  };
  const setFlag = (k: string, v: boolean | string): void => { store.update((x) => { x.flags[k] = v; }); };
  const toShelf = (): void => {
    // leaving the end of a book without questions completes it
    if (book && finished.current && !(book.questions || []).length) { finished.current = false; setView('shelf'); round.answer(true); return; }
    audio.stop();
    setView('shelf');
  };
  const exitRef = useRef<() => void>(() => undefined);
  exitRef.current = () => { if (viewRef.current === 'quiz') { audio.stop(); setView('shelf'); } else round.exit(); };
  const replayRef = useRef<() => void>(() => undefined);
  replayRef.current = () => { if (viewRef.current === 'quiz') sayRef.current(); else round.replay(); };
  const frameRound = { ...round, exit: () => exitRef.current(), replay: () => replayRef.current() } as RoundApi<unknown>;

  const auto = async (): Promise<void> => {
    const poll = async (fn: () => Element | null, ms = 6000): Promise<Element | null> => {
      for (let t = 0; t < ms / 20; t++) { const e = fn(); if (e) return e; await wait(env.fast ? 10 : 100); }
      return null;
    };
    if (viewRef.current === 'shelf') {
      const el = await poll(() => document.querySelector('.rd-cv[data-locked="0"]'));
      if (el) (el as HTMLElement).click();
    }
    await poll(() => document.querySelector('[data-testid="bookview"]'));
    if (viewRef.current === 'book') {
      const ready = await poll(() => (typeof (window as unknown as { __bookJump?: () => void }).__bookJump === 'function' ? document.body : null), 2000);
      if (ready) { const j = (window as unknown as { __bookJump?: () => void }).__bookJump; if (j) j(); }
      const q = await poll(() => document.querySelector('[data-testid="quiz"]'), 3000);
      if (q) (q as HTMLElement).click();
      else { const s = await poll(() => document.querySelector('[data-testid="to-shelf"]'), 3000); if (s) (s as HTMLElement).click(); }
    }
    for (let k = 0; k < 12; k++) {
      if (document.querySelector('[data-testid="round-done"]')) return;
      if (!document.querySelector('.rd-quiz')) { await wait(env.fast ? 10 : 100); continue; }
      const r = await poll(() => document.querySelector('.rd-quiz [data-answer="right"]:not([disabled])'), 3000);
      if (r) (r as HTMLElement).click();
      await wait(env.fast ? 30 : 1500);
    }
  };
  useAuto(auto);
  const hasAuto = true;
  void hasAuto;

  if (view === 'book' && book) {
    return (
      <div class="rd-fullscreen">
        <BookView book={book} mode={mode} onMode={(m) => setFlag('rd.mode', m)} fav={isFav(book.id)} onFav={() => setFlag('rd.fav.' + book.id, !isFav(book.id))}
          onShelf={toShelf} onQuiz={() => { audio.stop(); setView('quiz'); }}
          onFinished={() => { finished.current = true; setFlag('rd.read.' + book.id, true); }} />
      </div>
    );
  }
  return (
    <GameFrame round={frameRound} title={view === 'quiz' && book ? book.title : 'Boeken'} theme="rb-bg-reading">
      {view === 'quiz' && book
        ? <Quiz book={book} round={round as RoundApi<unknown>} onBack={() => setView('shelf')} sayRef={sayRef} />
        : <Shelf recommended={round.q.recommended} p={p} onOpen={open} round={round as RoundApi<unknown>} />}
    </GameFrame>
  );
}

export const library: GameDef = {
  id: 'reading.library',
  island: 'reading',
  title: 'Boeken',
  icon: 'boek',
  levels: 1,
  isOpen: (p) => content.books().some((b) => bookOpen(p, b)),
  itemsFor: (p) => content.books().filter((b) => bookOpen(p, b)).map((b) => 'book:' + b.id),
  Component: Library,
};
