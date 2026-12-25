import { beforeEach, describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/rng';
import { getProgress } from '../src/core/progress';
import { composeTrip } from '../src/core/trip';
import { Fragment } from 'preact';
import type { GameDef, IslandId } from '../src/core/types';
import { freshWorld } from './helpers';

const mk = (id: string, island: IslandId, items: string[] = ['gr:i']): GameDef => ({ id, island, title: id, icon: 'kat', levels: 3, isOpen: () => true, itemsFor: () => items, Component: Fragment as never });

describe('daily trip composer', () => {
  beforeEach(async () => { await freshWorld(); });
  it('makes 5..7 stops and ends with the reward', () => {
    const games = [mk('letters.a', 'letters'), mk('letters.b', 'letters', ['gr:k']), mk('writing.a', 'writing'), mk('reading.a', 'reading'), mk('music.a', 'music'), mk('numbers.a', 'numbers'), mk('words.a', 'words')];
    const t = composeTrip(games, getProgress(), makeRng(1), 20000);
    expect(t.length).toBeGreaterThanOrEqual(5);
    expect(t.length).toBeLessThanOrEqual(8);
    expect(t[t.length - 1].kind).toBe('reward');
    expect(t[0].kind).toBe('easy');
    const kinds = t.map((s) => s.kind);
    expect(kinds).toContain('write');
    expect(kinds).toContain('read');
    expect(kinds).toContain('play');
  });
  it('alternates music and numbers by day', () => {
    const games = [mk('letters.a', 'letters'), mk('music.a', 'music'), mk('numbers.a', 'numbers')];
    const a = composeTrip(games, getProgress(), makeRng(1), 20000).find((s) => s.kind === 'play');
    const b = composeTrip(games, getProgress(), makeRng(1), 20001).find((s) => s.kind === 'play');
    expect(a?.gameId).not.toBe(b?.gameId);
  });
  it('copes with one game, with none, and with games that throw', () => {
    expect(composeTrip([], getProgress(), makeRng(1)).map((s) => s.kind)).toEqual(['reward']);
    const bad: GameDef = { ...mk('x.a', 'letters'), isOpen: () => { throw new Error('boom'); } };
    expect(composeTrip([bad], getProgress(), makeRng(1)).length).toBe(1);
    const one = composeTrip([mk('letters.a', 'letters')], getProgress(), makeRng(1));
    expect(one.length).toBeGreaterThanOrEqual(2);
  });
  it('asks for unseen items in the "new" stop', () => {
    const games = [mk('letters.a', 'letters', ['gr:i', 'gr:k'])];
    const t = composeTrip(games, getProgress(), makeRng(1), 5);
    const n = t.find((s) => s.kind === 'new');
    expect(n?.focusItems).toContain('gr:i');
  });
});
