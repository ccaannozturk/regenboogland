import type { IslandId } from '@/core/types';

export interface IslandMeta { id: IslandId; name: string; blurb: string; colour: string; dark: string; bg: string; x: number; y: number }
/** x,y: centre on the 16u x 10u map stage, in units of u */
export const ISLANDS_META: IslandMeta[] = [
  { id: 'letters', name: 'Letterbos', blurb: 'Letters en klanken', colour: '#5fd08a', dark: '#2f9d5c', bg: 'rb-bg-letters', x: 1.9, y: 4.6 },
  { id: 'reading', name: 'Leesberg', blurb: 'Lezen', colour: '#9d86ff', dark: '#6a50e0', bg: 'rb-bg-reading', x: 5.1, y: 4.4 },
  { id: 'numbers', name: 'Telkasteel', blurb: 'Tellen en rekenen', colour: '#ff8fb8', dark: '#e0568a', bg: 'rb-bg-numbers', x: 10.9, y: 4.4 },
  { id: 'words', name: 'Woordentuin', blurb: 'Woorden', colour: '#ffd23f', dark: '#d9a400', bg: 'rb-bg-words', x: 14.1, y: 4.6 },
  { id: 'writing', name: 'Schrijfstrand', blurb: 'Schrijven', colour: '#ffb866', dark: '#d9822a', bg: 'rb-bg-writing', x: 3.9, y: 7.75 },
  { id: 'music', name: 'Muziekmeer', blurb: 'Muziek', colour: '#5cc4ff', dark: '#2a8fd6', bg: 'rb-bg-music', x: 12.2, y: 7.75 },
];
export function metaOf(id: IslandId): IslandMeta { return ISLANDS_META.find((i) => i.id === id) as IslandMeta; }
