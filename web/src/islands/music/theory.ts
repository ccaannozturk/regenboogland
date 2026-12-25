/**
 * Music theory helpers shared by the Muziekmeer games: spelling, staff positions, names, colours, ranges.
 * "Step" = diatonic position: octave * 7 + letter (C = 0 ... B = 6). Middle C (midi 60) is step 28.
 */
export type Acc = -1 | 0 | 1;
export type Pref = 'sharp' | 'flat';
export type NameStyle = 'abc' | 'doremi';
export type ClefName = 'treble' | 'bass';

const LETTER_OF_PC_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const ACC_OF_PC_SHARP: Acc[] = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const LETTER_OF_PC_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const ACC_OF_PC_FLAT: Acc[] = [0, -1, 0, -1, 0, 0, -1, 0, -1, 0, -1, 0];
const PC_OF_LETTER = [0, 2, 4, 5, 7, 9, 11];

export interface Spelled { step: number; acc: Acc }

export function spell(midi: number, pref: Pref = 'sharp'): Spelled {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  const l = pref === 'sharp' ? LETTER_OF_PC_SHARP[pc] : LETTER_OF_PC_FLAT[pc];
  const a = pref === 'sharp' ? ACC_OF_PC_SHARP[pc] : ACC_OF_PC_FLAT[pc];
  return { step: oct * 7 + l, acc: a };
}
export function midiOf(step: number, acc: Acc = 0): number {
  const oct = Math.floor(step / 7);
  const l = ((step % 7) + 7) % 7;
  return (oct + 1) * 12 + PC_OF_LETTER[l] + acc;
}
export function isBlack(midi: number): boolean { return [1, 3, 6, 8, 10].indexOf(((midi % 12) + 12) % 12) >= 0; }
export function letterOf(step: number): number { return ((step % 7) + 7) % 7; }

/** bottom and top line step of a clef */
export const CLEF_LINES: Record<ClefName, { bottom: number; top: number; middle: number }> = {
  treble: { bottom: 30, top: 38, middle: 34 },
  bass: { bottom: 18, top: 26, middle: 22 },
};

export type KeySig = 'C' | 'F' | 'G' | 'D' | 'Bb';
/** letters (0=C..6=B) that the key signature alters, with the direction */
export function keyAlters(key: KeySig | string): { letter: number; acc: Acc }[] {
  switch (key) {
    case 'G': return [{ letter: 3, acc: 1 }];
    case 'D': return [{ letter: 3, acc: 1 }, { letter: 0, acc: 1 }];
    case 'F': return [{ letter: 6, acc: -1 }];
    case 'Bb': return [{ letter: 6, acc: -1 }, { letter: 2, acc: -1 }];
    default: return [];
  }
}
export function keyPref(key: string): Pref { return key === 'F' || key === 'Bb' ? 'flat' : 'sharp'; }
/** staff step where the key signature accidental of a letter is drawn */
export function keySigStep(letter: number, acc: Acc, clef: ClefName): number {
  // sharps order F C G D A E B; flats order B E A D G C F: positions on the staff
  const sharpPos: Record<ClefName, number[]> = { treble: [38, 35, 39, 36, 33, 37, 34], bass: [24, 21, 25, 22, 19, 23, 20] };
  const flatPos: Record<ClefName, number[]> = { treble: [34, 37, 33, 36, 32, 35, 31], bass: [20, 23, 19, 22, 18, 21, 17] };
  const sharpsOrder = [3, 0, 4, 1, 5, 2, 6];
  const flatsOrder = [6, 2, 5, 1, 4, 0, 3];
  if (acc > 0) return sharpPos[clef][sharpsOrder.indexOf(letter)];
  return flatPos[clef][flatsOrder.indexOf(letter)];
}

const ABC = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const DM = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
export function noteLabel(midi: number, style: NameStyle, pref: Pref = 'sharp', octave = false): string {
  const s = spell(midi, pref);
  const base = (style === 'abc' ? ABC : DM)[letterOf(s.step)];
  const mark = s.acc > 0 ? '\u266f' : s.acc < 0 ? '\u266d' : '';
  return base + mark + (octave ? String(Math.floor(s.step / 7)) : '');
}
/** audio id that says the note name (letter: l/c, solfege: v/music.solfege.do) */
export function noteVoice(midi: number, style: NameStyle, pref: Pref = 'sharp'): string {
  const l = letterOf(spell(midi, pref).step);
  return style === 'abc' ? 'l/' + ABC[l].toLowerCase() : 'v/music.solfege.' + DM[l];
}

/** colour per natural letter (the same for the key, the note and the fish) */
export const LETTER_COLOURS = ['#ff5a5a', '#ff9a3c', '#ffd23f', '#3ed598', '#35b8ff', '#7a5cff', '#ff6fa8'];
export function noteColour(midi: number, pref: Pref = 'sharp'): string {
  return LETTER_COLOURS[letterOf(spell(midi, pref).step)];
}

export function midiFreq(m: number): number { return 440 * Math.pow(2, (m - 69) / 12); }
export function freqMidi(f: number): number { return 69 + 12 * Math.log(f / 440) / Math.LN2; }

/** all natural notes (white keys) between lo and hi */
export function whiteKeys(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) out.push(m);
  return out;
}
export function allKeys(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) out.push(m);
  return out;
}

/** which clef shows a note when only one is shown (treble from middle C up) */
export function clefFor(midi: number): ClefName { return midi >= 60 ? 'treble' : 'bass'; }

/** number of ledger lines a note needs on a clef (positive = above, negative = below, 0 none) */
export function ledgerCount(step: number, clef: ClefName): number {
  const c = CLEF_LINES[clef];
  if (step > c.top + 1) return Math.floor((step - c.top) / 2);
  if (step < c.bottom - 1) return -Math.floor((c.bottom - step) / 2);
  return 0;
}
