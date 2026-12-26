import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { pushBack } from '@/native/bridge';
import type { Book } from '@/core/types';
import { Pic } from '@/ui';
import { hashString, placePics } from './layout';
import { SceneArt } from './scenes';
import { playHighlighted, tokensOf } from './speech';
import { sayWord, wordOfPic } from './data';
import { tapEl } from './common';

export type ReadMode = 'listen' | 'self';
export const GROUP_COLOURS = ['#9b7dff', '#ff6fa8', '#ff9a3c', '#3ed598', '#35b8ff', '#ffb02e', '#e86ad9', '#5ac36a', '#6a8cff'];
export function groupColour(g: number): string { return GROUP_COLOURS[g % GROUP_COLOURS.length]; }

interface Props {
  book: Book;
  mode: ReadMode;
  onMode(m: ReadMode): void;
  fav: boolean;
  onFav(): void;
  onShelf(): void;
  onQuiz(): void;
  onFinished(): void;
}
interface Flip { from: number; to: number; dir: 'f' | 'b' }

function pageFontSize(text: string): string {
  const n = text.length;
  return n <= 28 ? '0.88' : n <= 44 ? '0.76' : n <= 56 ? '0.68' : '0.6';
}

function ScenePage(p: { book: Book; page: number; onPic(pic: string): void; bounce: string }) {
  const pg = p.book.pages[p.page];
  const spots = placePics(pg.scene || 'tuin', pg.pics || [], hashString(p.book.id) + p.page * 31);
  return (
    <div class="rd-page rd-page-l">
      <SceneArt scene={pg.scene} />
      {spots.map((s) => (
        <div key={s.pic} class={'rd-spot' + (s.air ? ' is-air' : '')} style={{ left: s.x + '%', top: s.y + '%', width: s.w + '%' }}>
          {s.shadow ? <span class="rd-spot-shadow" /> : null}
          <button type="button" class={'rd-spot-btn' + (p.bounce === s.pic ? ' is-bounce' : '') + (s.air ? ' is-float' : '')} aria-label={wordOfPic(s.pic)} data-pic-spot={s.pic} onClick={() => p.onPic(s.pic)}>
            <Pic id={s.pic} />
          </button>
          {p.bounce === s.pic ? <span class="rd-spot-label rb-read">{wordOfPic(s.pic)}</span> : null}
        </div>
      ))}
    </div>
  );
}

function TextPage(p: { book: Book; page: number; lit: number; onWord(i: number): void }) {
  const pg = p.book.pages[p.page];
  const toks = tokensOf(pg.t);
  return (
    <div class="rd-page rd-page-r">
      <div class="rd-text-wrap">
        <p class="rd-bk-text rb-read" style={{ fontSize: 'calc(var(--u) * ' + pageFontSize(pg.t) + ')' }} data-testid="page-text">
          {toks.map((k, i) => (
            <span key={i}><button type="button" class={'rd-w' + (p.lit === i ? ' is-lit' : '')} data-small-ok onClick={() => p.onWord(i)}>{k.t}</button>{' '}</span>
          ))}
        </p>
      </div>
      <span class="rd-pageno">{p.page + 1}</span>
    </div>
  );
}

function CoverPage(p: { book: Book; onOpen(): void }) {
  const b = p.book;
  return (
    <div class="rd-page rd-page-r rd-cover" style={{ background: 'linear-gradient(160deg,' + groupColour(b.group) + ',' + '#fff' + ' 160%)' }}>
      <button type="button" class="rd-cover-in" aria-label="Open het boek" onClick={p.onOpen} data-testid="cover">
        <span class="rd-cover-stars" />
        <span class="rd-cover-pic"><Pic id={b.cover} /></span>
        <span class="rd-cover-title rb-read">{b.title}</span>
      </button>
    </div>
  );
}

function EndLeft(p: { book: Book }) {
  return (
    <div class="rd-page rd-page-l rd-end-l" style={{ background: 'linear-gradient(160deg,' + groupColour(p.book.group) + ', #fff 140%)' }}>
      <div class="rd-end-pic"><Pic id={p.book.cover} /></div>
      <div class="rd-end-word rb-read">Einde</div>
      <div class="rd-end-stars"><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg></div>
    </div>
  );
}

function EndRight(p: { hasQuiz: boolean; onQuiz(): void; onAgain(): void; onShelf(): void }) {
  return (
    <div class="rd-page rd-page-r rd-end-r">
      {p.hasQuiz ? (
        <button type="button" class="rd-end-btn is-green" data-testid="quiz" onClick={p.onQuiz}>
          <span class="rd-end-ico"><svg viewBox="0 0 24 24"><path d="M9 9.2a3.2 3.2 0 1 1 4.6 2.9c-1 .5-1.6 1.2-1.6 2.3M12 18v.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" /></svg></span>
          <span class="rd-end-lbl rb-read">Vragen</span>
        </button>
      ) : null}
      <button type="button" class="rd-end-btn is-purple" data-testid="again" onClick={p.onAgain}>
        <span class="rd-end-ico"><svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4.5h4.5" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
        <span class="rd-end-lbl rb-read">Nog eens</span>
      </button>
      <button type="button" class="rd-end-btn is-orange" data-testid="to-shelf" onClick={p.onShelf}>
        <span class="rd-end-ico"><svg viewBox="0 0 24 24"><path d="M4 20V6l6-2v16M12 20V4l6 2v14M3 20h18" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
        <span class="rd-end-lbl rb-read">Boekenplank</span>
      </button>
    </div>
  );
}

/** The open picture book: a real page turn, an illustrated scene on the left and large text on the right. */
export function BookView(p: Props) {
  const { book } = p;
  const n = book.pages.length;
  const last = n + 1;
  const [cur, setCur] = useState(0);
  const [flip, setFlip] = useState<Flip | null>(null);
  const [lit, setLit] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [readDone, setReadDone] = useState(false);
  const [bounce, setBounce] = useState('');
  const run = useRef(0);
  const alive = useRef(true);
  const fin = useRef(false);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const pageOf = (k: number): number => k - 1;

  const stopReading = (): void => { run.current++; audio.stop(); setLit(-1); setPlaying(false); };
  const readPage = async (k: number): Promise<void> => {
    if (k < 1 || k > n) return;
    const my = ++run.current;
    const i = pageOf(k);
    setPlaying(true); setReadDone(false); setLit(-1);
    await playHighlighted('b/' + book.id + '/' + i, book.pages[i].t, (w) => setLit(w), () => !alive.current || my !== run.current);
    if (!alive.current || my !== run.current) return;
    setPlaying(false); setLit(-1); setReadDone(true);
  };
  useEffect(() => { alive.current = true; const rm = pushBack(p.onShelf); return () => { alive.current = false; run.current++; audio.stop(); rm(); }; }, []);

  // arrive on a spread: read it in "read to me" mode, mark the book as read at the end
  const settled = flip === null;
  useEffect(() => {
    if (!settled) return undefined;
    setReadDone(false); setBounce('');
    if (cur >= 1 && cur <= n && p.mode === 'listen') {
      let cancelled = false;
      void wait(env.fast ? 5 : 550).then(() => { if (!cancelled && alive.current) void readPage(cur); });
      return () => { cancelled = true; };
    }
    if (cur === last && !fin.current) { fin.current = true; p.onFinished(); }
    return undefined;
  }, [cur, settled, p.mode]);

  const turn = (dir: 1 | -1): void => {
    if (flip) return;
    const to = cur + dir;
    if (to < 0 || to > last) return;
    stopReading();
    if (env.fast) { setCur(to); return; }
    audio.fx('page');
    setFlip({ from: cur, to, dir: dir > 0 ? 'f' : 'b' });
    void wait(680).then(() => { if (alive.current) { setCur(to); setFlip(null); } });
  };
  const again = (): void => { stopReading(); setFlip(null); setCur(1); };
  const toWord = (i: number): void => {
    stopReading();
    const t = tokensOf(book.pages[pageOf(cur)].t)[i];
    setLit(i);
    const my = ++run.current;
    void sayWord(t.t).then(() => { if (alive.current && my === run.current) setLit(-1); });
  };
  const onPic = (pic: string): void => {
    stopReading();
    setBounce(pic);
    void audio.play('w/' + wordOfPic(pic));
    void wait(1600).then(() => { if (alive.current) setBounce((b) => (b === pic ? '' : b)); });
  };
  const klaar = (): void => { if (!playing) void readPage(cur); };

  const leftIdx = flip ? (flip.dir === 'f' ? flip.from : flip.to) : cur;
  const rightIdx = flip ? (flip.dir === 'f' ? flip.to : flip.from) : cur;
  const faceL = (k: number) => (k === 0 ? <div class="rd-page rd-page-blank" /> : k <= n ? <ScenePage book={book} page={pageOf(k)} onPic={onPic} bounce={bounce} /> : <EndLeft book={book} />);
  const faceR = (k: number) => (k === 0 ? <CoverPage book={book} onOpen={() => turn(1)} /> : k <= n ? <TextPage book={book} page={pageOf(k)} lit={k === cur ? lit : -1} onWord={toWord} /> : <EndRight hasQuiz={(book.questions || []).length > 0} onQuiz={p.onQuiz} onAgain={again} onShelf={p.onShelf} />);
  const closed = flip ? flip.to === 0 : cur === 0;
  const onPageSpread = cur >= 1 && cur <= n && !flip;
  const glowNext = onPageSpread && readDone;

  const turnRef = useRef<(dir: 1 | -1) => void>(() => undefined);
  turnRef.current = turn;
  const stopSwipe = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    if (stopSwipe.current) { stopSwipe.current(); stopSwipe.current = null; }
    swipe.current = null;
  }, []);

  const finishSwipe = (e: PointerEvent, cancelled: boolean): void => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    swipe.current = null;
    if (stopSwipe.current) { stopSwipe.current(); stopSwipe.current = null; }
    if (cancelled) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 90) turnRef.current(dx < 0 ? 1 : -1);
  };
  const down = (e: PointerEvent): void => {
    if (swipe.current) return;
    const t = e.target as HTMLElement | null;
    if (t && t.closest && t.closest('button')) return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    const onWinUp = (ev: PointerEvent): void => finishSwipe(ev, false);
    const onWinCancel = (ev: PointerEvent): void => finishSwipe(ev, true);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    stopSwipe.current = () => {
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
    };
  };
  const up = (e: PointerEvent): void => finishSwipe(e, false);
  const cancelSwipe = (e: PointerEvent): void => finishSwipe(e, true);
  // the automatic player jumps to the end of the book
  useEffect(() => {
    (window as unknown as { __bookJump?: () => void }).__bookJump = () => { stopReading(); setFlip(null); setCur(last); };
    return () => { delete (window as unknown as { __bookJump?: () => void }).__bookJump; };
  }, []);
  void tapEl;

  return (
    <div class="rd-bookview" data-testid="bookview" data-spread={cur}>
      <div class="rd-stage">
        <button type="button" class="rb-icon-btn rd-bk-back" aria-label="Terug naar de plank" data-testid="to-shelf-top" onClick={p.onShelf}>
          <svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <button type="button" class={'rb-icon-btn rd-bk-fav' + (p.fav ? ' is-on' : '')} aria-label="Lievelingsboek" data-testid="fav" onClick={p.onFav}>
          <svg viewBox="0 0 24 24"><path d="M12 20.5C5 15.5 3 12.5 3 9a4.6 4.6 0 0 1 9-1.4A4.6 4.6 0 0 1 21 9c0 3.500-2 6.500-9 11.500z" fill={p.fav ? '#ff4f93' : 'none'} stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" /></svg>
        </button>
        {cur > 0 ? <button type="button" class="rb-icon-btn rd-bk-prev" aria-label="Vorige bladzijde" data-testid="prev" onClick={() => turn(-1)}><svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" /></svg></button> : null}
        {cur < last ? <button type="button" class={'rb-icon-btn rd-bk-next' + (glowNext ? ' is-glow' : '')} aria-label="Volgende bladzijde" data-testid="next" onClick={() => turn(1)}><svg viewBox="0 0 24 24"><path d="M9.5 5.5 16 12l-6.5 6.500" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" /></svg></button> : null}

        <div class={'rd-bk' + (closed ? ' is-closed' : '')} onPointerDown={down} onPointerUp={up} onPointerCancel={cancelSwipe} data-testid="book">
          <div class="rd-bk-shadow" />
          <div class="rd-bk-half rd-bk-l">{faceL(leftIdx)}</div>
          <div class="rd-bk-half rd-bk-r">{faceR(rightIdx)}</div>
          {flip ? (
            <div class={'rd-sheet ' + (flip.dir === 'f' ? 'is-fwd' : 'is-back')}>
              <div class="rd-face">{flip.dir === 'f' ? faceR(flip.from) : faceL(flip.from)}</div>
              <div class="rd-face rd-face-back">{flip.dir === 'f' ? faceL(flip.to) : faceR(flip.to)}</div>
            </div>
          ) : null}
          <div class="rd-bk-spine" />
        </div>

        {onPageSpread ? (
          <div class="rd-bk-bar">
            <div class="rd-mode" role="group" aria-label="Hoe wil je lezen?">
              <button type="button" class={'rd-mode-btn' + (p.mode === 'listen' ? ' is-on' : '')} data-testid="mode-listen" onClick={() => { stopReading(); p.onMode('listen'); }}>
                <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
                <span class="rb-read">Lees voor</span>
              </button>
              <button type="button" class={'rd-mode-btn' + (p.mode === 'self' ? ' is-on' : '')} data-testid="mode-self" onClick={() => { stopReading(); p.onMode('self'); }}>
                <svg viewBox="0 0 24 24"><path d="M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.500-6-1.500-9 .5-3-2-6-2-9-.5z M12 6v13.500" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" /></svg>
                <span class="rb-read">Zelf lezen</span>
              </button>
            </div>
            {p.mode === 'listen' ? (
              <button type="button" class={'rb-btn rb-btn-pink rd-act' + (playing ? ' is-playing' : '')} aria-label={playing ? 'Stop' : 'Lees voor'} data-testid="act-listen" onClick={() => { if (playing) stopReading(); else void readPage(cur); }}>
                <span class="rb-btn-in">{playing
                  ? <svg viewBox="0 0 24 24" class="rd-ico"><rect x="6" y="5" width="4.500" height="14" rx="1.500" fill="#fff" /><rect x="13.500" y="5" width="4.500" height="14" rx="1.500" fill="#fff" /></svg>
                  : <svg viewBox="0 0 24 24" class="rd-ico"><path d="M8 5l9 7-9 7z" fill="#fff" /></svg>}</span>
              </button>
            ) : (
              <button type="button" class="rb-btn rb-btn-green rd-act rd-klaar" aria-label="Klaar" data-testid="act-klaar" onClick={klaar}>
                <span class="rb-btn-in"><span class="rb-read">Klaar!</span></span>
              </button>
            )}
            <div class="rd-dots" aria-hidden="true">{book.pages.map((_, i) => <i key={i} class={i + 1 === cur ? 'is-now' : i + 1 < cur ? 'is-past' : ''} />)}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
