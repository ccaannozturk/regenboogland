import { makeOptions } from '@/core/variety';
import {
  COUNT_THINGS,
  DENOMS_ALL,
  PATTERN_THINGS,
  canMakeAmount,
  digitalTimeLabel,
  dutchTimeAudioId,
  dutchTimeLabel,
  focusNum,
  normHour,
  numItem,
  pickNumDistractors,
} from './kit';
import type { Denom, GenCtx, ThingDef } from './kit';

/** Pure question generators for all 10 Telkasteel games (testable without Preact/DOM). */

export interface NumOption {
  key: string;
  value: number;
  right: boolean;
}

/* ======================= 1. numbers.count ======================= */
export interface CountQ {
  target: number;
  thing: ThingDef;
  options: NumOption[];
  min: number;
  max: number;
  item: string;
  say: string[];
}

export function genCount(ctx: GenCtx): CountQ {
  const min = 1;
  const max = ctx.level <= 1 ? 5 : ctx.level === 2 ? 10 : 20;
  const lo = ctx.level >= 3 ? 6 : min;
  const cands: number[] = [];
  for (let n = lo; n <= max; n++) cands.push(n);
  const foc = focusNum(ctx.focus(), 'count', min, max);
  const target = foc !== undefined ? foc : ctx.fresh(cands, 'num.count.' + ctx.level, (n) => String(n));
  const thing = ctx.fresh(COUNT_THINGS, 'num.count.thing', (t) => t.id);
  const nOpt = ctx.level <= 1 ? 3 : 4;
  const wrongs = pickNumDistractors(target, min, max, nOpt - 1, ctx.rng);
  const options = makeOptions(target, wrongs, ctx.rng, (n) => String(n));
  return {
    target,
    thing,
    options,
    min,
    max,
    item: numItem('count', target),
    say: ['v/numbers.count.ask' + ((ctx.index % 3) + 1)],
  };
}

/* ======================= 2. numbers.flash ======================= */
export type FlashKind = 'dots' | 'dice' | 'fingers' | 'tenframe';
export interface FlashQ {
  target: number;
  kind: FlashKind;
  showMs: number;
  options: NumOption[];
  item: string;
  say: string[];
}

export function genFlash(ctx: GenCtx): FlashQ {
  let kinds: FlashKind[];
  let min: number;
  let max: number;
  let showMs: number;
  if (ctx.level <= 1) {
    kinds = ['dots', 'dice'];
    min = 1;
    max = 6;
    showMs = 1800;
  } else if (ctx.level === 2) {
    kinds = ['dots', 'dice', 'fingers', 'tenframe'];
    min = 1;
    max = 10;
    showMs = 1500;
  } else {
    kinds = ['tenframe', 'fingers', 'dots'];
    min = 4;
    max = 12;
    showMs = 1200;
  }
  const kind = ctx.fresh(kinds, 'num.flash.kind.' + ctx.level, (k) => k);
  const kMax = kind === 'dice' ? Math.min(max, 6) : kind === 'fingers' ? Math.min(max, 10) : max;
  const kMin = Math.min(min, kMax);
  const cands: number[] = [];
  for (let n = kMin; n <= kMax; n++) cands.push(n);
  const foc = focusNum(ctx.focus(), 'flash', kMin, kMax);
  const target = foc !== undefined ? foc : ctx.fresh(cands, 'num.flash.' + ctx.level, (n) => String(n));
  const optMin = 1;
  const optMax = Math.max(kMax, kind === 'dice' ? 6 : kind === 'fingers' ? 10 : 12);
  const nOpt = ctx.level <= 1 ? 3 : 4;
  const wrongs = pickNumDistractors(target, optMin, optMax, nOpt - 1, ctx.rng);
  const options = makeOptions(target, wrongs, ctx.rng, (n) => String(n));
  return {
    target,
    kind,
    showMs,
    options,
    item: numItem('flash', target),
    say: ['v/numbers.flash.ask' + ((ctx.index % 3) + 1)],
  };
}

/* ======================= 3. numbers.feed ======================= */
export interface FeedQ {
  target: number;
  maxPool: number;
  bundleFive: boolean;
  item: string;
  say: string[];
}

export function genFeed(ctx: GenCtx): FeedQ {
  const min = ctx.level >= 3 ? 6 : 1;
  const max = ctx.level <= 1 ? 5 : ctx.level === 2 ? 10 : 20;
  const cands: number[] = [];
  for (let n = min; n <= max; n++) cands.push(n);
  const foc = focusNum(ctx.focus(), 'feed', min, max);
  const target = foc !== undefined ? foc : ctx.fresh(cands, 'num.feed.' + ctx.level, (n) => String(n));
  return {
    target,
    maxPool: max,
    bundleFive: ctx.level >= 3,
    item: numItem('feed', target),
    say: ['v/numbers.feed.ask' + ((ctx.index % 3) + 1), 'n/' + target, target === 1 ? 'v/numbers.feed.carrot' : 'v/numbers.feed.carrots'],
  };
}

/* ======================= 4. numbers.line ======================= */
export type LineTask = 'next' | 'before' | 'missing' | 'back';
export interface LineQ {
  start: number;
  length: number;
  numbers: number[];
  hiddenIndex: number;
  target: number;
  task: LineTask;
  options: NumOption[];
  item: string;
  say: string[];
}

export function genLine(ctx: GenCtx): LineQ {
  const maxVal = ctx.level <= 3 ? 10 : 20;
  const tasks: LineTask[] =
    ctx.level <= 1
      ? ['next', 'before']
      : ctx.level === 2
        ? ['missing', 'next', 'before']
        : ctx.level === 3
          ? ['back', 'missing']
          : ['next', 'before', 'missing', 'back'];
  const task = ctx.fresh(tasks, 'num.line.task.' + ctx.level, (t) => t);
  const length = maxVal <= 10 ? 6 : 7;
  const maxStart = maxVal - length + 1;
  const start = ctx.rng.range(0, maxStart);
  const numbers: number[] = [];
  if (task === 'back') {
    for (let i = 0; i < length; i++) numbers.push(start + length - 1 - i);
  } else {
    for (let i = 0; i < length; i++) numbers.push(start + i);
  }
  let hiddenIndex: number;
  if (task === 'next') hiddenIndex = length - 1;
  else if (task === 'before') hiddenIndex = 0;
  else if (task === 'back') hiddenIndex = ctx.rng.range(2, length - 1);
  else hiddenIndex = ctx.rng.range(1, length - 2);

  const target = numbers[hiddenIndex];
  const nOpt = ctx.level <= 1 ? 3 : 4;
  const wrongs = pickNumDistractors(target, Math.max(0, start - 1), Math.min(maxVal, start + length), nOpt - 1, ctx.rng);
  const options = makeOptions(target, wrongs, ctx.rng, (n) => String(n));
  const askId =
    task === 'next'
      ? 'v/numbers.line.next'
      : task === 'before'
        ? 'v/numbers.line.before'
        : task === 'back'
          ? 'v/numbers.line.back'
          : 'v/numbers.line.missing';
  return {
    start,
    length,
    numbers,
    hiddenIndex,
    target,
    task,
    options,
    item: numItem('line', target),
    say: [askId],
  };
}

/* ======================= 5. numbers.compare ======================= */
export type CompareAsk = 'more' | 'fewer' | 'equal' | 'sign';
export type CompareAns = 'left' | 'right' | 'equal';
export interface CompareQ {
  mode: 'things' | 'numerals' | 'sign';
  ask: CompareAsk;
  left: number;
  right: number;
  answer: CompareAns;
  thing: ThingDef;
  item: string;
  say: string[];
}

export function genCompare(ctx: GenCtx): CompareQ {
  const mode: CompareQ['mode'] = ctx.level <= 1 ? 'things' : ctx.level === 2 ? 'numerals' : 'sign';
  const max = mode === 'things' ? 9 : 20;
  const min = 1;
  const thing = ctx.fresh(COUNT_THINGS, 'num.cmp.thing', (t) => t.id);

  let ask: CompareAsk;
  if (mode === 'sign') {
    ask = 'sign';
  } else {
    const asks: CompareAsk[] = ['more', 'fewer', 'equal'];
    ask = ctx.fresh(asks, 'num.cmp.ask.' + ctx.level, (a) => a);
  }

  let left = 1;
  let right = 1;
  let answer: CompareAns = 'equal';

  if (ask === 'equal') {
    // Mix equal pairs (~45%) and non-equal pairs so the child actually compares
    if (ctx.rng.chance(0.45)) {
      left = ctx.rng.range(min, max);
      right = left;
      answer = 'equal';
    } else {
      left = ctx.rng.range(min, max);
      const diff = ctx.rng.range(1, Math.min(4, max - min));
      right = left + diff <= max ? left + diff : left - diff;
      // Switch ask to more/fewer so there is always a single unambiguous right answer!
      ask = ctx.rng.chance(0.5) ? 'more' : 'fewer';
      answer = ask === 'more' ? (left > right ? 'left' : 'right') : (left < right ? 'left' : 'right');
    }
  } else if (ask === 'sign') {
    const wantEq = ctx.rng.chance(0.25);
    if (wantEq) {
      left = ctx.rng.range(min, max);
      right = left;
      answer = 'equal';
    } else {
      left = ctx.rng.range(min, max);
      right = ctx.rng.range(min, max);
      if (right === left) right = left < max ? left + 1 : left - 1;
      answer = left > right ? 'left' : 'right'; // 'left' means left > right ('>'), 'right' means left < right ('<')
    }
  } else {
    left = ctx.rng.range(min, max);
    if (ctx.rng.chance(0.22)) {
      right = left;
      answer = 'equal';
    } else {
      right = ctx.rng.range(min, max);
      if (right === left) right = left < max ? left + 1 : left - 1;
      answer = ask === 'more' ? (left > right ? 'left' : 'right') : (left < right ? 'left' : 'right');
    }
  }

  const sayId =
    ask === 'sign'
      ? 'v/numbers.compare.sign' + ((ctx.index % 2) + 1)
      : ask === 'more'
        ? 'v/numbers.compare.more'
        : ask === 'fewer'
          ? 'v/numbers.compare.fewer'
          : 'v/numbers.compare.equal';

  return {
    mode,
    ask,
    left,
    right,
    answer,
    thing,
    item: numItem('compare', Math.max(left, right)),
    say: [sayId],
  };
}

/* ======================= 6. numbers.split ======================= */
export type SplitScene = 'house' | 'beads';
export interface SplitQ {
  whole: number;
  known: number;
  missing: number;
  hideSide: 'left' | 'right';
  scene: SplitScene;
  options: NumOption[];
  item: string;
  say: string[];
}

export function genSplit(ctx: GenCtx): SplitQ {
  const minWhole = ctx.level <= 1 ? 2 : ctx.level === 2 ? 5 : 4;
  const maxWhole = ctx.level <= 1 ? 5 : 10;
  const cands: number[] = [];
  for (let w = minWhole; w <= maxWhole; w++) cands.push(w);
  const foc = focusNum(ctx.focus(), 'split', minWhole, maxWhole);
  const whole = foc !== undefined ? foc : ctx.fresh(cands, 'num.split.' + ctx.level, (n) => String(n));
  const scene: SplitScene =
    ctx.level <= 1
      ? 'house'
      : ctx.level === 2
        ? 'beads'
        : ctx.rng.chance(0.5)
          ? 'house'
          : 'beads';
  const known = ctx.rng.range(0, whole);
  const missing = whole - known;
  const hideSide: 'left' | 'right' = ctx.rng.chance(0.5) ? 'right' : 'left';
  const nOpt = ctx.level <= 1 ? 3 : 4;
  const wrongs = pickNumDistractors(missing, 0, whole, nOpt - 1, ctx.rng);
  const options = makeOptions(missing, wrongs, ctx.rng, (n) => String(n));
  return {
    whole,
    known,
    missing,
    hideSide,
    scene,
    options,
    item: numItem('split', whole),
    say: ['v/numbers.split.ask' + ((ctx.index % 3) + 1), 'n/' + whole],
  };
}

/* ======================= 7. numbers.plusmin ======================= */
export type SumOp = '+' | '-';
export interface PlusMinQ {
  op: SumOp;
  a: number;
  b: number;
  result: number;
  showThings: boolean;
  thing: ThingDef;
  options: NumOption[];
  item: string;
  say: string[];
}

export function genPlusMin(ctx: GenCtx): PlusMinQ {
  const showThings = ctx.level <= 2;
  const maxRes = ctx.level <= 3 ? 10 : 20;
  const op: SumOp =
    ctx.level <= 1 ? '+' : ctx.level === 2 ? '-' : ctx.rng.chance(0.5) ? '+' : '-';

  let a = 1;
  let b = 1;
  let result = 2;

  if (op === '+') {
    if (ctx.level >= 4) {
      result = ctx.rng.range(11, maxRes);
      a = ctx.rng.range(3, result - 2);
      b = result - a;
    } else {
      result = ctx.rng.range(2, maxRes);
      a = ctx.rng.range(1, result - 1);
      b = result - a;
    }
  } else {
    if (ctx.level >= 4) {
      a = ctx.rng.range(11, maxRes);
      b = ctx.rng.range(1, Math.min(a - 1, 10));
      result = a - b;
    } else {
      a = ctx.rng.range(2, maxRes);
      b = ctx.rng.range(1, a - 1);
      result = a - b;
    }
  }

  const thing = ctx.fresh(COUNT_THINGS, 'num.pm.thing', (t) => t.id);
  const nOpt = ctx.level <= 1 ? 3 : 4;
  const wrongs = pickNumDistractors(result, 0, maxRes, nOpt - 1, ctx.rng);
  const options = makeOptions(result, wrongs, ctx.rng, (n) => String(n));
  const opWord = op === '+' ? 'v/numbers.plusmin.plus' : 'v/numbers.plusmin.minus';
  return {
    op,
    a,
    b,
    result,
    showThings,
    thing,
    options,
    item: numItem(op === '+' ? 'plus' : 'minus', result),
    say: ['v/numbers.plusmin.ask', 'n/' + a, opWord, 'n/' + b],
  };
}

/* ======================= 8. numbers.clock ======================= */
export interface ClockTime {
  hour: number;
  minute: 0 | 30;
}
export interface ClockOption {
  key: string;
  value: ClockTime;
  label: string;
  digital: string;
  audioId: string;
  right: boolean;
}
export interface ClockQ {
  mode: 'read' | 'set';
  hour: number;
  minute: 0 | 30;
  label: string;
  digital: string;
  startHour: number;
  startMinute: 0 | 30;
  options: ClockOption[];
  item: string;
  say: string[];
}

export function clockKey(h: number, m: 0 | 30): string {
  return normHour(h) + '_' + (m === 30 ? '30' : '0');
}

export function genClock(ctx: GenCtx): ClockQ {
  const mode: 'read' | 'set' = ctx.level <= 2 ? 'read' : 'set';
  const allowHalf = ctx.level === 2 || ctx.level >= 4;
  const allTimes: ClockTime[] = [];
  for (let h = 1; h <= 12; h++) {
    allTimes.push({ hour: h, minute: 0 });
    if (allowHalf) allTimes.push({ hour: h, minute: 30 });
  }
  const target = ctx.fresh(allTimes, 'num.clock.' + ctx.level, (t) => clockKey(t.hour, t.minute));
  const label = dutchTimeLabel(target.hour, target.minute);
  const digital = digitalTimeLabel(target.hour, target.minute);

  // Start hands on a different time in set mode so the child always drags/moves them
  let startHour = normHour(target.hour + ctx.rng.range(2, 9));
  let startMinute: 0 | 30 = allowHalf && ctx.rng.chance(0.5) ? 30 : 0;
  if (startHour === target.hour && startMinute === target.minute) {
    startHour = normHour(target.hour + 3);
  }

  let options: ClockOption[] = [];
  if (mode === 'read') {
    const nOpt = ctx.level <= 1 ? 3 : 4;
    const pool = ctx.rng.shuffle(
      allTimes.filter((t) => !(t.hour === target.hour && t.minute === target.minute)),
    );
    // Prioritize confusing pairs (e.g. for 3:30 "half vier", include 4:30 or 4:00 or 3:00!)
    const trap: ClockTime[] = [];
    if (target.minute === 30) {
      trap.push({ hour: normHour(target.hour + 1), minute: 30 });
      trap.push({ hour: target.hour, minute: 0 });
      trap.push({ hour: normHour(target.hour + 1), minute: 0 });
    } else {
      if (allowHalf) trap.push({ hour: target.hour, minute: 30 });
      trap.push({ hour: normHour(target.hour + 1), minute: 0 });
      trap.push({ hour: normHour(target.hour - 1), minute: 0 });
    }
    const wrongs: ClockTime[] = [];
    const seen = new Set<string>([clockKey(target.hour, target.minute)]);
    const addUnique = (t: ClockTime): void => {
      if (wrongs.length >= nOpt - 1) return;
      const k = clockKey(t.hour, t.minute);
      if (seen.has(k)) return;
      if (!allowHalf && t.minute !== 0) return;
      seen.add(k);
      wrongs.push(t);
    };
    ctx.rng.shuffle(trap).forEach(addUnique);
    pool.forEach(addUnique);

    options = makeOptions(target, wrongs, ctx.rng, (t) => clockKey(t.hour, t.minute)).map((o) => ({
      key: o.key,
      value: o.value,
      label: dutchTimeLabel(o.value.hour, o.value.minute),
      digital: digitalTimeLabel(o.value.hour, o.value.minute),
      audioId: dutchTimeAudioId(o.value.hour, o.value.minute),
      right: o.right,
    }));
  }

  const itemNum = target.minute === 30 ? target.hour * 100 + 30 : target.hour;
  return {
    mode,
    hour: target.hour,
    minute: target.minute,
    label,
    digital,
    startHour,
    startMinute,
    options,
    item: numItem('clock', itemNum),
    say:
      mode === 'read'
        ? ['v/numbers.clock.read' + ((ctx.index % 2) + 1)]
        : ['v/numbers.clock.set' + ((ctx.index % 2) + 1), dutchTimeAudioId(target.hour, target.minute)],
  };
}

/* ======================= 9. numbers.money ======================= */
export interface MoneyQ {
  price: number;
  denoms: readonly Denom[];
  shopItem: ThingDef;
  item: string;
  say: string[];
}

export function genMoney(ctx: GenCtx): MoneyQ {
  let denoms: readonly Denom[];
  let min: number;
  let max: number;
  if (ctx.level <= 1) {
    denoms = [1, 2];
    min = 2;
    max = 6;
  } else if (ctx.level === 2) {
    denoms = [1, 2, 5];
    min = 3;
    max = 15;
  } else {
    denoms = DENOMS_ALL;
    min = 6;
    max = 28;
  }
  const cands: number[] = [];
  for (let n = min; n <= max; n++) {
    if (canMakeAmount(n, denoms)) cands.push(n);
  }
  const foc = focusNum(ctx.focus(), 'money', min, max);
  const price = foc !== undefined && canMakeAmount(foc, denoms) ? foc : ctx.fresh(cands, 'num.money.' + ctx.level, (n) => String(n));
  const shopItem = ctx.fresh(COUNT_THINGS, 'num.money.shop', (t) => t.id);
  return {
    price,
    denoms,
    shopItem,
    item: numItem('money', price),
    say: ['v/numbers.money.ask' + ((ctx.index % 3) + 1), 'n/' + price, 'v/numbers.money.euro'],
  };
}

/* ======================= 10. numbers.pattern ======================= */
export type PatternCell = { kind: 'pic'; thing: ThingDef } | { kind: 'num'; val: number };
export interface PatternOpt {
  key: string;
  cell: PatternCell;
  right: boolean;
}
export interface PatternQ {
  ruleId: string;
  isNumeric: boolean;
  seq: PatternCell[];
  answer: PatternCell;
  options: PatternOpt[];
  item: string;
  say: string[];
}

const PIC_SCHEMES: { id: string; numId: number; pat: number[] }[] = [
  { id: 'ab', numId: 1, pat: [0, 1, 0, 1, 0, 1] },
  { id: 'aab', numId: 2, pat: [0, 0, 1, 0, 0, 1] },
  { id: 'abb', numId: 3, pat: [0, 1, 1, 0, 1, 1] },
  { id: 'abc', numId: 4, pat: [0, 1, 2, 0, 1, 2] },
  { id: 'aabb', numId: 5, pat: [0, 0, 1, 1, 0, 0] },
];

export function genPattern(ctx: GenCtx): PatternQ {
  const useNumber = ctx.level >= 3 && ctx.rng.chance(0.5);
  if (useNumber) {
    const step = ctx.rng.pick([1, 2, 3, 5]);
    const start = step === 5 ? ctx.rng.pick([5, 10, 15, 20]) : ctx.rng.range(1, step === 1 ? 12 : 6);
    const seqVals: number[] = [];
    for (let i = 0; i < 4; i++) seqVals.push(start + i * step);
    const target = start + 4 * step;
    const seq: PatternCell[] = seqVals.map((val) => ({ kind: 'num', val }));
    const answer: PatternCell = { kind: 'num', val: target };
    const wrongs = pickNumDistractors(target, Math.max(0, target - step * 2 - 2), target + step * 2 + 2, 3, ctx.rng);
    const options = makeOptions(target, wrongs, ctx.rng, (v) => String(v)).map((o) => ({
      key: o.key,
      cell: { kind: 'num' as const, val: o.value },
      right: o.right,
    }));
    return {
      ruleId: 'num' + step,
      isNumeric: true,
      seq,
      answer,
      options,
      item: numItem('pattern', 10 + step),
      say: ['v/numbers.pattern.num' + ((ctx.index % 2) + 1)],
    };
  }

  const allowed =
    ctx.level <= 1
      ? PIC_SCHEMES.slice(0, 2)
      : ctx.level === 2
        ? PIC_SCHEMES.slice(0, 4)
        : PIC_SCHEMES;
  const scheme = ctx.fresh(allowed, 'num.pat.scheme.' + ctx.level, (s) => s.id);
  const pool = ctx.rng.shuffle(PATTERN_THINGS);
  const chosen = pool.slice(0, 4);
  // Last slot in pattern is the one to predict (keep prefix length 5..6 so rule is crystal clear)
  const seqIdx = scheme.id === 'aabb' ? [0, 0, 1, 1, 0, 0] : scheme.pat;
  // For 'aabb' predicting index 6 (value 1) makes the cycle complete cleanly; seqIdx[0..5] = [0,0,1,1,0,0] -> next is 1
  const nextVal = scheme.id === 'aabb' ? 1 : scheme.pat[scheme.pat.length - 1];
  const visible = scheme.id === 'aabb' ? seqIdx : seqIdx.slice(0, seqIdx.length - 1);

  const seq: PatternCell[] = visible.map((k) => ({ kind: 'pic', thing: chosen[k] }));
  const rightThing = chosen[nextVal];
  const answer: PatternCell = { kind: 'pic', thing: rightThing };
  const nOpt = ctx.level <= 1 ? 3 : 4;
  const wrongThings = chosen.filter((t) => t.id !== rightThing.id).slice(0, nOpt - 1);
  const options = makeOptions(rightThing, wrongThings, ctx.rng, (t) => t.id).map((o) => ({
    key: o.key,
    cell: { kind: 'pic' as const, thing: o.value },
    right: o.right,
  }));

  return {
    ruleId: scheme.id,
    isNumeric: false,
    seq,
    answer,
    options,
    item: numItem('pattern', scheme.numId),
    say: ['v/numbers.pattern.ask' + ((ctx.index % 3) + 1)],
  };
}
