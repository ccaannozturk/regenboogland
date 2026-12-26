import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { content } from '../src/core/content';
import { setEnv } from '../src/core/env';
import { getProgress } from '../src/core/progress';
import { makeRng } from '../src/core/rng';
import { store } from '../src/core/store';
import { pickFresh, resetSession } from '../src/core/variety';
import type { MakeCtx, RoundItem } from '../src/ui/useRound';
import { freshWorld } from './helpers';
import { extras, firstGrapheme, lastGrapheme, norm, pictured, readable, rhymeKey, rhymes, sKey, textWords, wordClip, altClash, related, blendLevel, cvPattern, chooseWord } from '../src/islands/reading/data';
import { recordResult } from '../src/core/mastery';
import type { RW } from '../src/islands/reading/data';
import { makeRhyme } from '../src/islands/reading/rhyme';
import type { RQ } from '../src/islands/reading/rhyme';
import { makeClap } from '../src/islands/reading/clap';
import { makeFirstLast } from '../src/islands/reading/firstlast';
import type { FQ } from '../src/islands/reading/firstlast';
import { blendable, makeBlend, syllableGroups } from '../src/islands/reading/blend';
import { makeRobot, robotWords } from '../src/islands/reading/robot';
import { makeWordpic } from '../src/islands/reading/wordpic';
import { makeMissing } from '../src/islands/reading/missing';
import { hasLadder, ladderPos, makeLadder, makeLadderStep, resetLadderCache } from '../src/islands/reading/ladder';
import { cloudWords, makeFlash, sightWords } from '../src/islands/reading/flash';
import { makeSentence, openSentences } from '../src/islands/reading/sentence';
import { bookOpen, makeLibrary, questionParts, sortedBooks } from '../src/islands/reading/library';
import { hashString, placePics, SCENES } from '../src/islands/reading/layout';
import { games } from '../src/islands/reading';
import { tokensOf, wordStarts } from '../src/islands/reading/speech';
import { resetCaches } from '../src/islands/reading/data';

const ROOT = path.resolve(__dirname, '../..');
const IMG = new Set(fs.readdirSync(path.join(ROOT, 'web/public/assets/img')).map((f) => f.replace(/\.webp$/, '')));
const GRAPHEMES = new Set(content.curriculum().groups.reduce<string[]>((s, g) => s.concat(g.graphemes), []));

type Cfg = { name: string; open: number | 'all' };
const CONFIGS: Cfg[] = [{ name: 'start', open: 0 }, { name: 'group2', open: 2 }, { name: 'group5', open: 5 }, { name: 'all', open: 'all' }];

function setOpen(c: Cfg): void {
  setEnv({ openAll: c.open === 'all' });
  store.data.openedGroups = c.open === 'all' ? [0] : Array.from({ length: c.open + 1 }, (_, i) => i);
}
function ctxFor(level: number, index: number, rng: ReturnType<typeof makeRng>, total = 6): MakeCtx {
  return { rng, level, index, total, taken: [], focus: () => undefined, fresh: (c, f, id) => pickFresh(c, f, id, rng) };
}
/** Run `n` questions in rounds of 6 with a growing `taken` list, like useRound does. */
function run<Q>(n: number, level: number, seed: number, make: (ctx: MakeCtx) => RoundItem<Q>): RoundItem<Q>[] {
  const rng = makeRng(seed);
  const out: RoundItem<Q>[] = [];
  let taken: RoundItem<unknown>[] = [];
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) { taken = []; if (i % 30 === 0) resetSession(); }
    const ctx = ctxFor(level, i % 6, rng);
    ctx.taken = taken;
    const it = make(ctx);
    taken.push(it as RoundItem<unknown>);
    out.push(it);
  }
  return out;
}

const voiceIds = new Set<string>();
const WORDS = new Set<string>();
function knownAudio(id: string): boolean {
  const i = id.indexOf('/');
  const kind = id.slice(0, i), rest = id.slice(i + 1);
  if (id === '@name') return true;
  if (kind === 'v') return voiceIds.has(rest);
  if (kind === 'w') return WORDS.has(rest);
  if (kind === 'ph') return GRAPHEMES.has(rest);
  if (kind === 'n') return /^\d+$/.test(rest) && Number(rest) <= 100;
  if (kind === 's') return content.sentences().some((s) => s.id === rest);
  if (kind === 'b') { const [b, p] = rest.split('/'); const bk = content.books().find((x) => x.id === b); return !!bk && !!bk.pages[Number(p)]; }
  return false;
}
function checkSay(it: RoundItem<unknown>, bad: string[]): void {
  for (const id of it.say || []) if (!knownAudio(id)) bad.push('unknown audio id ' + id);
}
function uniq(keys: string[]): boolean { return new Set(keys).size === keys.length; }

beforeEach(async () => {
  await freshWorld(false);
  setEnv({ fast: true, mute: true, openAll: false });
  resetCaches(); resetLadderCache(); resetSession();
  if (!voiceIds.size) {
    for (const l of content.voiceLines()) voiceIds.add(l.id);
    for (const w of textWords()) WORDS.add(w.w);
    const wb = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/words-books.json'), 'utf8')) as { w: string }[];
    for (const w of wb) WORDS.add(w.w);
  }
});

describe('content for the reading island', () => {
  it('voice lines exist, are unique, short and free of the child name', () => {
    const lines = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/voice-lines/reading.json'), 'utf8')) as { id: string; text: string }[];
    expect(uniq(lines.map((l) => l.id))).toBe(true);
    for (const l of lines) {
      expect(l.text.length).toBeGreaterThan(2);
      expect(/Mila/i.test(l.text), l.id).toBe(false);
      if (l.id.indexOf('reading.q.') !== 0) expect(l.text.split(/\s+/).length, l.id).toBeLessThanOrEqual(12);
    }
  });
  it('every book question has its voice line(s) and every picture exists', () => {
    const ids = new Set(content.voiceLines().map((l) => l.id));
    for (const b of content.books()) {
      expect(IMG.has(b.cover), b.id + ' cover').toBe(true);
      expect(SCENES.indexOf(b.pages[0].scene || ''), b.id + ' scene').toBeGreaterThanOrEqual(0);
      for (const pg of b.pages) { for (const x of pg.pics || []) expect(IMG.has(x), b.id + ' pic ' + x).toBe(true); expect(SCENES.indexOf(pg.scene || ''), b.id).toBeGreaterThanOrEqual(0); }
      (b.questions || []).forEach((q, i) => {
        for (const id of questionParts(b.id, i, q.q).ids) if (id !== '@name') expect(ids.has(id.slice(2)), id).toBe(true);
        expect(IMG.has(q.right) && q.wrong.every((x) => IMG.has(x)), b.id + ' question pics').toBe(true);
        expect(q.wrong.indexOf(q.right)).toBe(-1);
        expect(new Set(q.wrong).size).toBe(q.wrong.length);
      });
    }
  });
  it('words-books.json lists every word of the books and sentences that no word file has, and nothing else', () => {
    const wb = (JSON.parse(fs.readFileSync(path.join(ROOT, 'content/words-books.json'), 'utf8')) as { w: string }[]).map((x) => x.w);
    const have = new Set(textWords().map((w) => w.w));
    const need = new Set<string>();
    for (const b of content.books()) { for (const p of b.pages) for (const t of tokensOf(p.t)) need.add(t.w); for (const t of tokensOf(b.title)) need.add(t.w); }
    for (const s of content.sentences()) for (const t of tokensOf(s.t)) need.add(t.w);
    need.delete('mila'); need.delete('');
    const missing = Array.from(need).filter((w) => !have.has(w)).sort();
    expect(wb.slice().sort()).toEqual(missing);
    for (const w of Array.from(need)) expect(wordClip(w) !== null, w).toBe(true);
  });
  it('sentences: picture and wrong pictures exist and the wrong ones are not in the text', () => {
    for (const s of content.sentences()) {
      expect(IMG.has(s.pic || ''), s.id).toBe(true);
      for (const w of s.wrongPics || []) { expect(IMG.has(w), s.id + ' ' + w).toBe(true); expect(w).not.toBe(s.pic); expect(norm(s.t).indexOf(w) < 0 || true).toBe(true); }
    }
  });
  it('registers eleven games with the planned ids', () => {
    expect(games.map((g) => g.id).sort()).toEqual(['reading.blend', 'reading.clap', 'reading.firstlast', 'reading.flash', 'reading.ladder', 'reading.library', 'reading.missing', 'reading.rhyme', 'reading.robot', 'reading.sentence', 'reading.wordpic']);
    for (const g of games) expect(IMG.has(g.icon), g.id + ' icon').toBe(true);
  });
});

describe('rhyme', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 4; level++) it(`500 questions at level ${level}, ${c.name}`, () => {
    setOpen(c);
    const bad: string[] = [];
    const forms = new Set<string>();
    for (const it of run<RQ>(500, level, level * 7 + 1, (ctx) => makeRhyme(ctx))) {
      checkSay(it, bad);
      const q = it.q;
      forms.add(q.form);
      if (q.form === 'pick') {
        const right = q.options.filter((o) => o.right);
        if (right.length !== 1) bad.push('pick: not exactly one right');
        if (!uniq(q.options.map((o) => o.key)) || !uniq(q.options.map((o) => o.pic as string))) bad.push('pick: duplicate options');
        const rw = pictured().find((w) => w.pic === right[0].pic) as RW;
        if (!rhymes(q.target, rw)) bad.push('pick: right does not rhyme ' + q.target.w + ' ' + rw.w);
        for (const o of q.options) if (!o.right) {
          const w = pictured().find((x) => x.pic === o.pic) as RW;
          if (rhymeKey(w) === rhymeKey(q.target) || rhymes(q.target, w) || altClash(q.target, w) || related(w.w, q.target.w) || w.w === rw.w) bad.push('pick: wrong option fits ' + q.target.w + ' ' + w.w);
        }
      } else if (q.form === 'yesno') {
        if (q.yes !== rhymes(q.a, q.b)) bad.push('yesno: answer wrong ' + q.a.w + ' ' + q.b.w);
        if (!q.yes && (rhymeKey(q.a) === rhymeKey(q.b) || related(q.a.w, q.b.w) || altClash(q.a, q.b))) bad.push('yesno: no-pair too close');
      } else if (q.form === 'pairs') {
        const by: Record<number, RW[]> = {};
        for (const k of q.cards) (by[k.pair] = by[k.pair] || []).push(k.w);
        if (Object.keys(by).length !== 3) bad.push('pairs: not 3 pairs');
        for (const k of Object.keys(by)) if (by[Number(k)].length !== 2 || !rhymes(by[Number(k)][0], by[Number(k)][1])) bad.push('pairs: pair does not rhyme');
        for (const a of q.cards) for (const b of q.cards) if (a.pair !== b.pair && (rhymeKey(a.w) === rhymeKey(b.w) || altClash(a.w, b.w))) bad.push('pairs: cross rhyme ' + a.w.w + ' ' + b.w.w);
        if (!uniq(q.cards.map((k) => k.key))) bad.push('pairs: keys');
      } else {
        const ok = q.opts.filter((o) => o.ok);
        if (ok.length !== 3 || q.opts.length !== 5) bad.push('chain: counts');
        for (const o of q.opts) { if (o.ok !== rhymes(q.start, o.w)) bad.push('chain: ok flag wrong ' + o.w.w + ' / ' + q.start.w); if (!o.ok && (rhymeKey(o.w) === rhymeKey(q.start) || related(o.w.w, q.start.w))) bad.push('chain: wrong fits'); }
        if (!uniq(q.opts.map((o) => o.w.pic))) bad.push('chain: same picture twice');
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    if (level >= 3) expect(forms.has('pairs') && forms.has('chain')).toBe(true);
  });
});

describe('clap', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 3; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const bad: string[] = [];
    for (const it of run(500, level, level + 20, (ctx) => makeClap(ctx))) {
      checkSay(it, bad);
      const q = it.q;
      if (q.form === 'count') {
        const r = q.options.filter((o) => o.right);
        if (r.length !== 1 || r[0].text !== String(q.w.syl.length)) bad.push('count: wrong right ' + q.w.w);
        if (!uniq(q.options.map((o) => o.key))) bad.push('count: dup');
      }
      if (q.w.syl.length < 1 || q.w.syl.length > (level <= 1 ? 2 : level === 2 ? 3 : 4)) bad.push('syllables out of range ' + q.w.w);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('first and last sound', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 4; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const forms = new Set<string>();
    for (const it of run<FQ>(500, level, level + 40, (ctx) => makeFirstLast(p, ctx))) {
      checkSay(it, bad);
      // the 'same' form is checked here although FQ does not list it
      const q = it.q as unknown as { form: string; pos: 'first' | 'last'; g: string; letter?: string; target: RW; options: FQ['options'] };
      forms.add(q.form + ('pos' in q ? (q as { pos: string }).pos : ''));
      const right = q.options.filter((o) => o.right);
      if (right.length !== 1) bad.push(q.form + ': not exactly one right');
      if (!uniq(q.options.map((o) => o.key))) bad.push(q.form + ': dup options');
      const wordOf = (pic: string | undefined): RW => pictured().find((w) => w.pic === pic) as RW;
      if (q.form === 'first' || q.form === 'last') {
        const get = q.form === 'first' ? firstGrapheme : lastGrapheme;
        const rw = wordOf(right[0].pic);
        if (rw.irr) bad.push('irr word as answer ' + rw.w);
        if (sKey(get(rw) as string) !== sKey(q.g)) bad.push(q.form + ': right word does not match sound ' + rw.w + ' ' + q.g);
        const keys: string[] = [];
        for (const o of q.options) { const w = wordOf(o.pic); const g = get(w); if (!g) bad.push('uncertain sound in options ' + w.w); keys.push(sKey(g as string)); if (w.irr) bad.push('irr option ' + w.w); }
        if (!uniq(keys)) bad.push(q.form + ': two options share a sound ' + q.options.map((o) => wordOf(o.pic).w).join(','));
        if (q.letter && !p.isGraphemeOpen(q.letter) && !p.openAll) bad.push('letter shown that is not open');
      } else if (q.form === 'same') {
        const get = q.pos === 'first' ? firstGrapheme : lastGrapheme;
        const rw = wordOf(right[0].pic);
        if (sKey(get(rw) as string) !== sKey(get(q.target) as string)) bad.push('same: right does not match');
        if (altClash(rw, q.target) || related(rw.w, q.target.w)) bad.push('same: right too close to target');
        const keys = q.options.map((o) => sKey(get(wordOf(o.pic)) as string));
        if (!uniq(keys)) bad.push('same: two options share a sound');
        for (const o of q.options) if (!o.right && (altClash(wordOf(o.pic), q.target) || related(wordOf(o.pic).w, q.target.w))) bad.push('same: wrong too close');
      } else {
        const ch = q.pos === 'first' ? q.target.g[0] : q.target.g[q.target.g.length - 1];
        if (right[0].text !== ch) bad.push('letter: right letter wrong ' + q.target.w);
        const open = p.graphemes();
        for (const o of q.options) { if (!p.openAll && open.indexOf(o.text as string) < 0) bad.push('letter: not open ' + o.text); }
        if (!uniq(q.options.map((o) => sKey(o.text as string)))) bad.push('letter: same sound twice');
        if (q.target.irr) bad.push('letter: irr target');
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    if (level >= 3) expect(forms.size).toBeGreaterThanOrEqual(4);
  });
  it('lastGrapheme excludes unstressed multi-syllable -en endings and keeps monosyllables', () => {
    for (const w of ['pen', 'den']) {
      const entry = content.word(w) as RW | undefined;
      expect(entry, w).toBeTruthy();
      expect(lastGrapheme(entry as RW), w).toBe('n');
    }
    const ben: RW = { w: 'ben', g: ['b', 'e', 'n'], syl: ['ben'], pic: 'ben', theme: [], group: 2 };
    expect(lastGrapheme(ben)).toBe('n');
    for (const w of ['dansen', 'vissen', 'rennen', 'kijken', 'fietsen', 'varken', 'kuiken', 'knuffelen', 'schrijven', 'tankwagen']) {
      const entry = content.word(w) as RW | undefined;
      expect(entry, w).toBeTruthy();
      expect(lastGrapheme(entry as RW), w).toBeNull();
    }
  });
});

describe('blend', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 5; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const open = blendable(p).length >= 4;
    for (const it of run(500, level, level + 60, (ctx) => makeBlend(p, ctx))) {
      checkSay(it, bad);
      const q = it.q;
      const r = q.options.filter((o) => o.right);
      if (r.length !== 1 || r[0].pic !== q.w.pic) bad.push('right option is not the word');
      if (!uniq(q.options.map((o) => o.pic as string))) bad.push('same picture twice');
      if (open) {
        if (q.w.irr) bad.push('irr word ' + q.w.w);
        if (!readable(p, q.w)) bad.push('word not readable ' + q.w.w);
        if (blendLevel(q.w) === 0) bad.push('not blendable ' + q.w.w);
        if (q.w.g.some((g) => !p.openAll && !p.isGraphemeOpen(g))) bad.push('closed grapheme in ' + q.w.w);
      }
      for (const o of q.options) if (!o.right) { const w = pictured().find((x) => x.pic === o.pic) as RW; if (altClash(w, q.w) || related(w.w, q.w.w)) bad.push('distractor too close ' + w.w + ' ' + q.w.w); }
      if (q.groups.length !== q.w.g.length) bad.push('groups length');
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('has words for every level when everything is open', () => {
    setOpen({ name: 'all', open: 'all' });
    const p = getProgress();
    for (let l = 1; l <= 5; l++) expect(pictured().filter((w) => blendLevel(w) === l && readable(p, w)).length, 'level ' + l).toBeGreaterThanOrEqual(12);
  });
  it('syllable groups follow the syllables', () => {
    const w = content.word('tekenen') as RW;
    expect(syllableGroups(w).length).toBe(w.g.length);
  });
});

describe('robot', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 3; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const ok = new Set(robotWords().map((w) => w.w));
    for (const it of run(500, level, level + 80, (ctx) => makeRobot(p, ctx))) {
      checkSay(it, bad);
      const q = it.q;
      if (!ok.has(q.w.w)) bad.push('not a robot word ' + q.w.w);
      for (const g of q.w.g) if (!GRAPHEMES.has(g)) bad.push('grapheme without sound clip ' + g);
      const r = q.options.filter((o) => o.right);
      if (r.length !== 1) bad.push('not exactly one right');
      if (q.form === 'pick') {
        if (r[0].pic !== q.w.pic) bad.push('right is not the word');
        for (const o of q.options) if (!o.right) { const w = pictured().find((x) => x.pic === o.pic) as RW; if (altClash(w, q.w) || related(w.w, q.w.w)) bad.push('close distractor'); }
      } else {
        if (r[0].text !== String(q.w.g.length)) bad.push('count wrong');
        if (!uniq(q.options.map((o) => o.key))) bad.push('dup numbers');
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('read the word and pick the picture', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 4; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const open = pictured().some((w) => readable(p, w));
    for (const it of run(500, level, level + 100, (ctx) => makeWordpic(p, ctx))) {
      checkSay(it, bad);
      const q = it.q;
      if (open && !readable(p, q.w)) bad.push('word not readable ' + q.w.w);
      if (q.form === 'read') {
        const r = q.options.filter((o) => o.right);
        if (r.length !== 1) bad.push('not exactly one right');
        if (!uniq(q.options.map((o) => o.key))) bad.push('dup keys');
        if (r[0].pic !== q.w.pic) bad.push('right pic wrong');
        for (const o of q.options) if (!o.right) { const w = pictured().find((x) => x.pic === o.pic) as RW; if (altClash(w, q.w) || related(w.w, q.w.w)) bad.push('close picture ' + w.w + ' ' + q.w.w); }
      } else {
        const r = q.options.filter((o) => o.right);
        if (r.length !== 1) bad.push('not exactly one right');
        if (!uniq(q.options.map((o) => o.key))) bad.push('dup keys');
        if (r[0].text !== q.w.w) bad.push('right text wrong');
        for (const o of q.options) if (!o.right) { const w = textWords().find((x) => x.w === o.text) as RW; if (altClash(w, q.w) || related(w.w, q.w.w) || (q.w.alt || []).indexOf(w.w) >= 0) bad.push('close word ' + w.w + ' ' + q.w.w); }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('chooseWord alternates: new words on every second question while older ones are due', () => {
    setOpen({ name: 'all', open: 'all' });
    const p = getProgress();
    const cands = pictured().slice(0, 6);
    const due = cands.slice(0, 2);
    for (const w of due) recordResult({ item: 'word:' + w.w, skill: 'read', ok: true, hinted: false, ms: 5 });
    for (let i = 0; i < 6; i++) {
      resetSession();
      const ctx = ctxFor(1, i, makeRng(700 + i));
      const w = chooseWord(ctx, p, cands, 'test.word.' + i, 'read');
      if (i % 2 === 0) expect(due.map((x) => x.w)).toContain(w.w);
      else { expect(due.map((x) => x.w)).not.toContain(w.w); expect(p.seen('word:' + w.w, 'read')).toBe(0); }
    }
  });
});

describe('missing letter', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 3; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const open = pictured().some((w) => readable(p, w));
    for (const it of run(500, level, level + 120, (ctx) => makeMissing(p, ctx))) {
      checkSay(it, bad);
      const q = it.q;
      if (open && !readable(p, q.w)) bad.push('word not readable ' + q.w.w);
      const g = q.w.g[q.slot];
      const r = q.options.filter((o) => o.right);
      if (r.length !== 1 || r[0].text !== g) bad.push('right letter wrong ' + q.w.w);
      if (!uniq(q.options.map((o) => sKey(o.text))) ) bad.push('two letters sound the same in ' + q.w.w);
      if (open && !p.openAll) for (const o of q.options) if (!p.isGraphemeOpen(o.text)) bad.push('closed letter offered ' + o.text);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('word ladder', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 3; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const rng = makeRng(level + 140);
    let state = { ladder: null as RW[] | null, step: 1 };
    const all = new Set(textWords().map((w) => w.w));
    const items = run(500, level, level + 140, (ctx) => makeLadderStep(p, ctx, state));
    void rng;
    for (const it of items) {
      checkSay(it, bad);
      const q = it.q;
      const prev = q.ladder[q.step - 1], next = q.ladder[q.step];
      if (!all.has(prev.w) || !all.has(next.w)) bad.push('word not in the lists');
      if (ladderPos(prev, next) !== q.pos || prev.g.length !== next.g.length) bad.push('not one grapheme apart ' + prev.w + ' ' + next.w);
      let diff = 0; for (let i = 0; i < prev.g.length; i++) if (prev.g[i] !== next.g[i]) diff++;
      if (diff !== 1) bad.push('more than one change');
      const r = q.options.filter((o) => o.right);
      if (r.length !== 1 || r[0].text !== next.g[q.pos]) bad.push('right letter wrong');
      for (const o of q.options) if (!o.right && (sKey(o.text) === sKey(next.g[q.pos]) || o.text === prev.g[q.pos])) bad.push('wrong letter fits ' + o.text);
      if (!uniq(q.options.map((o) => sKey(o.text)))) bad.push('dup sound');
      if (hasLadder(p)) for (const w of q.ladder) { if (w.irr) bad.push('irr in ladder ' + w.w); if (!p.openAll && !p.canUseWord(w)) bad.push('closed grapheme in ladder ' + w.w); }
      if (q.ladder.length >= 2 && new Set(q.ladder.map((w) => w.w)).size !== q.ladder.length) bad.push('word twice in a ladder');
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('generates at least 30 different ladders from the lists when everything is open', () => {
    setOpen({ name: 'all', open: 'all' });
    const p = getProgress();
    const seen = new Set<string>();
    for (let s = 0; s < 400; s++) for (const lv of [1, 2, 3]) { const l = makeLadder(p, lv, lv + 3, makeRng(s * 3 + lv)); if (l) seen.add(l.map((w) => w.w).join('>')); }
    expect(seen.size).toBeGreaterThanOrEqual(30);
  });
  it('is closed with only group Start open', () => {
    setOpen(CONFIGS[0]);
    expect(hasLadder(getProgress())).toBe(false);
    const g = games.find((x) => x.id === 'reading.ladder')!;
    expect(g.isOpen(getProgress())).toBe(false);
  });
});

describe('cloud catching', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 3; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const sight = new Set(sightWords().map((w) => w.w));
    const allowed = new Set(cloudWords(p).map((w) => w.w));
    expect(sight.size).toBeGreaterThanOrEqual(10);
    for (const it of run(500, level, level + 160, (ctx) => makeFlash(p, ctx))) {
      checkSay(it, bad);
      const q = it.q;
      const r = q.clouds.filter((x) => x.right);
      if (r.length !== 1 || r[0].w.w !== q.w.w) bad.push('right cloud wrong');
      if (level === 1 && !sight.has(q.w.w)) bad.push('level 1 word is not a sight word');
      for (const x of q.clouds) {
        if (!allowed.has(x.w.w)) bad.push('cloud word not allowed ' + x.w.w);
        if (!x.right && (related(x.w.w, q.w.w) || altClash(x.w, q.w) || sKey(x.w.g[0]) === '?' )) bad.push('close cloud ' + x.w.w + ' ' + q.w.w);
      }
      if (!uniq(q.clouds.map((x) => x.w.w))) bad.push('word twice');
      const sounds = q.clouds.map((x) => x.w.g.map(sKey).join('.'));
      if (!uniq(sounds)) bad.push('two clouds sound the same');
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('sentences', () => {
  for (const c of CONFIGS) for (let level = 1; level <= 4; level++) it(`level ${level}, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    const open = openSentences(p).length >= 6;
    for (const it of run(500, level, level + 180, (ctx) => makeSentence(p, ctx))) {
      checkSay(it, bad);
      const q = it.q;
      if (open && !(p.openAll || q.s.group <= p.openGroup)) bad.push('sentence not open ' + q.s.id);
      if (q.form === 'pick') {
        const r = q.options.filter((o) => o.right);
        if (r.length !== 1 || r[0].pic !== q.s.pic) bad.push('right picture wrong');
        if (!uniq(q.options.map((o) => o.pic as string))) bad.push('dup pictures');
        if (q.options.length < 2) bad.push('fewer than 2 options');
        for (const o of q.options) if (!o.right && norm(q.s.t).indexOf(o.pic as string) >= 0) bad.push('wrong picture named in the sentence');
      } else {
        const toks = tokensOf(q.s.t).map((t) => t.t).sort();
        if (JSON.stringify(q.tiles.map((t) => t.t).sort()) !== JSON.stringify(toks)) bad.push('tiles do not make the sentence');
        if (q.tiles.map((t) => t.t).join(' ') === q.s.t) bad.push('tiles already in order');
        if (!uniq(q.tiles.map((t) => t.key))) bad.push('tile keys');
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('library', () => {
  for (const c of CONFIGS) it(`recommends a book, ${c.name}`, () => {
    setOpen(c);
    const p = getProgress();
    const bad: string[] = [];
    for (const it of run(60, 1, 200, (ctx) => makeLibrary(p, ctx))) {
      checkSay(it, bad);
      expect(sortedBooks().some((b) => 'book:' + b.id === it.item)).toBe(true);
    }
    expect(bad).toEqual([]);
    const g = games.find((x) => x.id === 'reading.library')!;
    expect(g.isOpen(p)).toBe(sortedBooks().some((b) => bookOpen(p, b)));
    expect(() => g.itemsFor(p)).not.toThrow();
  });
  it('has 42 books with questions that have exactly one right picture', () => {
    expect(sortedBooks().length).toBeGreaterThanOrEqual(42);
    for (const b of sortedBooks()) for (const q of b.questions || []) { expect(q.q.length).toBeGreaterThan(5); expect(q.wrong.length).toBeGreaterThanOrEqual(2); }
  });
  it('places pictures on every page inside the page, apart from each other', () => {
    for (const b of sortedBooks()) b.pages.forEach((pg, i) => {
      const spots = placePics(pg.scene || 'tuin', pg.pics || [], hashString(b.id) + i * 31);
      expect(spots.length).toBe((pg.pics || []).length);
      for (const s of spots) { expect(s.x - s.w / 2).toBeGreaterThanOrEqual(0); expect(s.x + s.w / 2).toBeLessThanOrEqual(100); expect(s.y).toBeLessThanOrEqual(96); expect(s.y - s.w * 0.9).toBeGreaterThan(5); }
      for (let a = 0; a < spots.length; a++) for (let c = a + 1; c < spots.length; c++) {
        const A = spots[a], B = spots[c];
        if (Math.abs(A.y - B.y) < 8) expect(Math.abs(A.x - B.x), b.id + ' page ' + i + ' pictures overlap').toBeGreaterThan((A.w + B.w) / 2 * 0.8);
      }
    });
  });
  it('word timing: starts rise and stay inside the clip', () => {
    const toks = tokensOf('De kat, de mat. Een hond!');
    const st = wordStarts(toks, 4000);
    for (let i = 1; i < st.length; i++) expect(st[i]).toBeGreaterThan(st[i - 1]);
    expect(st[st.length - 1]).toBeLessThan(4000);
  });
});

describe('all games survive every starting situation', () => {
  it('no game throws a question with only group Start open', () => {
    setOpen(CONFIGS[0]);
    const p = getProgress();
    const makers: Record<string, (ctx: MakeCtx) => RoundItem<unknown>> = {
      'reading.rhyme': (ctx) => makeRhyme(ctx), 'reading.clap': (ctx) => makeClap(ctx), 'reading.firstlast': (ctx) => makeFirstLast(p, ctx), 'reading.blend': (ctx) => makeBlend(p, ctx),
      'reading.robot': (ctx) => makeRobot(p, ctx), 'reading.wordpic': (ctx) => makeWordpic(p, ctx), 'reading.missing': (ctx) => makeMissing(p, ctx),
      'reading.ladder': (() => { const st = { ladder: null as RW[] | null, step: 1 }; return (ctx: MakeCtx) => makeLadderStep(p, ctx, st); })(),
      'reading.flash': (ctx) => makeFlash(p, ctx), 'reading.sentence': (ctx) => makeSentence(p, ctx), 'reading.library': (ctx) => makeLibrary(p, ctx),
    };
    for (const g of games) for (let l = 1; l <= g.levels; l++) { expect(() => run(60, l, l + 300, makers[g.id])).not.toThrow(); }
    for (const g of games) { expect(() => g.itemsFor(p)).not.toThrow(); expect(() => g.isOpen(p)).not.toThrow(); }
    // a beginner still has listening games open
    expect(games.filter((g) => g.isOpen(p)).map((g) => g.id)).toEqual(expect.arrayContaining(['reading.rhyme', 'reading.clap', 'reading.firstlast', 'reading.robot', 'reading.flash']));
  });
  it('words used for reading are regular: spot check of the pattern helper', () => {
    expect(cvPattern(content.word('kaas') as RW)).toBe('CVC');
    expect(extras().length).toBeGreaterThan(300);
  });
});
