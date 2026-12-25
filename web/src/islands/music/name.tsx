import { useMemo, useState } from 'preact/hooks';
import './music.css';
import { audio } from '@/audio';
import { store } from '@/core/store';
import type { Rng } from '@/core/rng';
import type { GameDef, GameProps } from '@/core/types';
import { ChoiceGrid, GameFrame, useRound } from '@/ui';
import type { ChoiceOption } from '@/ui';
import { judge, say3 } from './common';
import { layoutStaff, StaffView } from './staff';
import { playSequence } from './synth';
import type { Layout } from './staff';
import { allKeys, isBlack, noteLabel, noteVoice, whiteKeys } from './theory';
import type { ClefName, NameStyle, Pref } from './theory';

/**
 * music.name: name the note on the staff / find the note with a given name on the staff / which note is higher.
 */
export type NameForm = 'see' | 'hear' | 'higher';
export interface NameOpt { key: string; right: boolean; midi: number; text: string; say: string }
export interface NameQ { form: NameForm; clef: ClefName | 'grand'; pref: Pref; target: number; options: NameOpt[]; style: NameStyle; name: string }

interface Def { pool: number[]; clef: ClefName | 'grand'; forms: NameForm[]; n: number }
export function nameLevel(level: number): Def {
  switch (Math.max(1, Math.min(6, level))) {
    case 1: return { pool: [60, 62, 64], clef: 'treble', forms: ['see'], n: 3 };
    case 2: return { pool: whiteKeys(60, 67), clef: 'treble', forms: ['see', 'hear'], n: 3 };
    case 3: return { pool: whiteKeys(60, 81), clef: 'treble', forms: ['see', 'hear', 'higher'], n: 4 };
    case 4: return { pool: whiteKeys(43, 60), clef: 'bass', forms: ['see', 'hear', 'higher'], n: 4 };
    case 5: return { pool: whiteKeys(48, 76), clef: 'grand', forms: ['see', 'hear', 'higher'], n: 4 };
    default: return { pool: allKeys(55, 72), clef: 'grand', forms: ['see', 'higher'], n: 4 };
  }
}
const pc = (m: number): number => ((m % 12) + 12) % 12;

export function makeNameQ(level: number, rng: Rng, fresh: <T>(c: readonly T[], form: string, id: (t: T) => string) => T, style: NameStyle, focus?: number): NameQ {
  const d = nameLevel(level);
  const form = fresh(d.forms, 'name.form', (f) => f);
  let pool = d.pool;
  if (level >= 6) { const b = pool.filter(isBlack); if (rng.chance(0.65)) pool = b; }
  const pref: Pref = rng.chance(0.5) ? 'sharp' : 'flat';
  const label = (m: number): string => noteLabel(m, style, pref);
  let target = focus !== undefined && pool.indexOf(focus) >= 0 ? focus : fresh(pool, 'name.note.' + level, (m) => String(m));
  let options: NameOpt[];
  const mk = (m: number, right: boolean): NameOpt => ({ key: 'n' + m, right, midi: m, text: label(m), say: level >= 6 ? '' : noteVoice(m, style, pref) });
  if (form === 'higher') {
    // two notes, clearly apart; the higher one is right
    const others = pool.filter((m) => Math.abs(m - target) >= 3);
    const other = rng.pick(others.length ? others : pool.filter((m) => m !== target));
    options = [mk(target, target > other), mk(other, other > target)];
    target = Math.max(target, other);
    options = rng.shuffle(options);
  } else {
    const wrong: number[] = [];
    // distinct pitch classes, so no second option has the same name (C4 and C5 are both "do")
    const cands = rng.shuffle(pool.filter((m) => pc(m) !== pc(target)));
    for (const m of cands) {
      if (wrong.length >= d.n - 1) break;
      if (wrong.some((w) => pc(w) === pc(m) || label(w) === label(m))) continue;
      if (label(m) === label(target)) continue;
      wrong.push(m);
    }
    options = rng.shuffle([mk(target, true)].concat(wrong.map((m) => mk(m, false))));
  }
  return { form, clef: d.clef, pref, target, options, style, name: label(target) };
}

function staffOf(midi: number, clef: ClefName | 'grand', pref: Pref, coloured = false): Layout {
  return layoutStaff([{ events: [{ midi, beats: 1, acc: isBlack(midi) ? (pref === 'flat' ? -1 : 1) : 0 }] }], { clef, coloured, tail: 1.6 });
}

function NameGame(props: GameProps) {
  const round = useRound<NameQ>({
    gameId: 'music.name', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      const f = ctx.focus();
      const q = makeNameQ(ctx.level, ctx.rng, ctx.fresh, store.data.settings.noteNames, f && f.indexOf('note:') === 0 ? Number(f.slice(5)) : undefined);
      const first = ctx.index === 0 ? ['v/music.name.intro'] : [];
      const ask = say3('music.name.ask.' + q.form, ctx.rng);
      const say = q.form === 'hear' ? first.concat([ask, noteVoice(q.target, q.style, q.pref)]) : first.concat([ask]);
      return { item: 'note:' + q.target, skill: 'name', q, rightKey: 'n' + q.target, say };
    },
  });
  const q = round.q;
  const big = useMemo(() => staffOf(q.target, q.clef, q.pref, q.style === 'doremi'), [q.target, q.clef, q.pref, q.style]);
  const minis = useMemo(() => q.options.map((o) => staffOf(o.midi, q.clef, q.pref)), [q]);
  const [picked, setPicked] = useState('');

  const options: ChoiceOption[] = q.options.map((o) => ({ key: o.key, right: o.right, text: o.text, say: o.say || undefined }));
  const tapStaff = (o: NameOpt): void => {
    if (round.locked) return;
    setPicked(o.key);
    // the note sounds as it is tapped: it does not say which one is asked for
    playSequence([{ midi: o.midi, at: 0, dur: 0.7 }], 'piano');
    judge(round, o.right, o.key);
  };
  const title = q.form === 'see' ? 'Hoe heet de noot?' : q.form === 'hear' ? 'Waar staat de noot?' : 'Welke is hoger?';

  return (
    <GameFrame round={round} title={title} theme="rb-bg-music">
      <div class={'mu-name is-' + q.form}>
        {q.form === 'see' ? (
          <div class="mu-name-staff"><StaffView layout={big} fit="contain" label="Een noot" testid="name-staff" /></div>
        ) : null}
        {q.form === 'hear' ? <div class="mu-name-word" data-testid="name-word">{q.name}</div> : null}
        {q.form === 'see' ? <ChoiceGrid round={round} options={options} colour="purple" size={q.options.length > 3 ? 'm' : 'l'} /> : (
          <div class="mu-staff-opts" role="group">
            {q.options.map((o, i) => {
              const wrong = round.wrongKeys.indexOf(o.key) >= 0 && !o.right;
              return (
                <button key={o.key} type="button" class={'mu-staff-opt' + (round.glowing(o.key) ? ' is-glow' : '') + (wrong ? ' is-dim' : '') + (round.phase === 'success' && o.right ? ' is-won' : '')}
                  data-answer={o.right ? 'right' : 'wrong'} disabled={round.locked && picked !== o.key} onClick={() => tapStaff(o)} aria-label={'Noot ' + (i + 1)}>
                  <StaffView layout={minis[i]} fit="contain" label="Een noot" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </GameFrame>
  );
}

export const nameGame: GameDef = {
  id: 'music.name',
  island: 'music',
  title: 'Noten noemen',
  icon: 'noot',
  levels: 6,
  isOpen: () => true,
  itemsFor: () => [60, 62, 64, 65, 67].map((m) => 'note:' + m),
  Component: NameGame,
};
void audio;
