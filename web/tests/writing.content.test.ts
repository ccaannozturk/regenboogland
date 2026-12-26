import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { areasOf, PICTURES, roomForLabel } from '../src/islands/writing/pictures';
import { KINDS, THEMES, pathVariants } from '../src/islands/writing/paths';
import { makeRng } from '../src/core/rng';
import { setEnv } from '../src/core/env';
import { getProgress } from '../src/core/progress';
import { store } from '../src/core/store';
import { pickFresh, resetSession } from '../src/core/variety';
import { digraphs, hearPool, makeHear } from '../src/islands/writing/hear';
import type { MakeCtx, RoundItem } from '../src/ui/useRound';
import { freshWorld } from './helpers';

describe('colouring pictures', () => {
  it('has at least 12 pictures, each with 4 colours and room for a label in every area', () => {
    expect(PICTURES.length).toBeGreaterThanOrEqual(12);
    const bad: string[] = [];
    for (const pic of PICTURES) {
      const a = areasOf(pic);
      for (let c = 0; c < 4; c++) if (a.filter((x) => x.c === c).length === 0) bad.push(pic.id + ' colour ' + c + ' unused');
      for (const x of a) if (!roomForLabel(x)) bad.push(pic.id + ' area ' + x.i + ' room ' + x.room);
    }
    expect(bad.join('\n')).toBe('');
  });
});

describe('magic paths', () => {
  it('has 25+ kind x theme variants, every path runs left to right inside the view', () => {
    expect(pathVariants()).toBeGreaterThanOrEqual(25);
    const r = makeRng(1);
    for (const k of KINDS) {
      const pts = k.make(r);
      expect(pts.length, k.id).toBeGreaterThan(10);
      for (const p of pts) { expect(p[0]).toBeGreaterThanOrEqual(8); expect(p[0]).toBeLessThanOrEqual(192); expect(p[1]).toBeGreaterThanOrEqual(2); expect(p[1]).toBeLessThanOrEqual(98); }
    }
  });
  it('uses pictures that exist', () => {
    const dir = path.resolve(__dirname, '../public/assets/img');
    const missing: string[] = [];
    for (const t of THEMES) for (const id of [t.from, t.to]) if (!fs.existsSync(path.join(dir, id + '.webp'))) missing.push(id);
    expect(missing.join(' ')).toBe('');
  });
});

describe('picture sheet (set DUMP_PICS=<file> to write an html review sheet)', () => {
  it('renders', () => {
    const out = process.env.DUMP_PICS;
    if (!out) return;
    const cell = (pic: (typeof PICTURES)[number]): string => {
      const parts = pic.shapes.map((s) => {
        const f = s.c < 0 ? '#7a4a1a' : pic.palette[s.c];
        const st = ' fill="' + f + '" stroke="#6c5d9b" stroke-width="2"';
        if (s.t === 'c') return '<circle cx="' + s.x + '" cy="' + s.y + '" r="' + s.r + '"' + st + '/>';
        if (s.t === 'e') return '<ellipse cx="' + s.x + '" cy="' + s.y + '" rx="' + s.rx + '" ry="' + s.ry + '"' + st + '/>';
        if (s.t === 'r') return '<rect x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h + '" rx="' + (s.rx || 0) + '"' + st + '/>';
        if (s.t === 'p') return '<polygon points="' + s.pts.map((q) => q.join(',')).join(' ') + '"' + st + '/>';
        return '';
      });
      const labels = areasOf(pic).map((a) => '<text x="' + a.lx + '" y="' + (a.ly + 5) + '" font-size="14" text-anchor="middle" fill="#000">' + (a.c) + '</text>');
      return '<div style="display:inline-block;margin:4px;font:12px sans-serif"><svg width="230" height="230" viewBox="0 0 200 200" style="background:#fff">' + parts.join('') + labels.join('') + '</svg><br>' + pic.id + '</div>';
    };
    fs.writeFileSync(out, '<html><body style="margin:4px;width:1500px">' + PICTURES.map(cell).join('') + '</body></html>');
  });
});

describe('writing.hear level 2 pool', () => {
  it('mixes digraphs with single letters when fewer than 3 digraphs are open, and never repeats in a row', async () => {
    await freshWorld(false);
    setEnv({ openAll: false });
    store.data.openedGroups = [0, 1];
    resetSession();
    const p = getProgress();
    const di = digraphs(p);
    expect(di.length).toBeGreaterThan(0);
    expect(di.length).toBeLessThan(3);
    const hp = hearPool(p, 2);
    expect(hp.kind).toBe('grapheme');
    expect(hp.pool).toEqual(expect.arrayContaining(di));
    expect(hp.pool.some((g) => g.length === 1)).toBe(true);
    const rng = makeRng(42);
    const taken: RoundItem<unknown>[] = [];
    for (let i = 0; i < 20; i++) {
      const ctx: MakeCtx = { rng, level: 2, index: i, total: 20, taken, focus: () => undefined, fresh: (c, f, id) => pickFresh(c, f, id, rng) };
      const it = makeHear(p, ctx);
      if (i > 0) expect(it.item).not.toBe(taken[i - 1].item);
      taken.push(it as RoundItem<unknown>);
    }
  });

  it('uses only digraphs when at least 3 digraphs are open, and never repeats in a row', async () => {
    await freshWorld(false);
    setEnv({ openAll: true });
    store.data.openedGroups = [];
    resetSession();
    const p = getProgress();
    const di = digraphs(p);
    expect(di.length).toBeGreaterThanOrEqual(3);
    const hp = hearPool(p, 2);
    expect(hp.kind).toBe('grapheme');
    expect(hp.pool).toEqual(di);
    expect(hp.pool.every((g) => g.length >= 2)).toBe(true);
    const rng = makeRng(7);
    const taken: RoundItem<unknown>[] = [];
    for (let i = 0; i < 20; i++) {
      const ctx: MakeCtx = { rng, level: 2, index: i, total: 20, taken, focus: () => undefined, fresh: (c, f, id) => pickFresh(c, f, id, rng) };
      const it = makeHear(p, ctx);
      expect(it.q.target.length).toBeGreaterThanOrEqual(2);
      if (i > 0) expect(it.item).not.toBe(taken[i - 1].item);
      taken.push(it as RoundItem<unknown>);
    }
  });
});
