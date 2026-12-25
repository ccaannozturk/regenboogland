/** Static catalogue of things the child can earn. Drawing is in world/ (SVG); this is data only. */
export type Slot = 'head' | 'eyes' | 'neck' | 'back' | 'body' | 'tail' | 'colour';
export interface WardrobeItem { id: string; slot: Slot; name: string; price: number; free?: boolean }

const I = (id: string, slot: Slot, name: string, price: number, free = false): WardrobeItem => ({ id, slot, name, price, free });
export const SLOTS: { id: Slot; name: string }[] = [
  { id: 'head', name: 'Hoofd' }, { id: 'eyes', name: 'Bril' }, { id: 'neck', name: 'Hals' }, { id: 'back', name: 'Rug' },
  { id: 'body', name: 'Kleren' }, { id: 'tail', name: 'Staart' }, { id: 'colour', name: 'Kleur' },
];
export const WARDROBE: WardrobeItem[] = [
  I('head.crown', 'head', 'Gouden kroon', 0, true), I('head.flowers', 'head', 'Bloemenkrans', 4), I('head.wizard', 'head', 'Tovenaarshoed', 8),
  I('head.bow', 'head', 'Grote strik', 5), I('head.party', 'head', 'Feesthoedje', 6), I('head.pirate', 'head', 'Piratenhoed', 10),
  I('head.santa', 'head', 'Kerstmuts', 6), I('head.starband', 'head', 'Sterrenband', 7), I('head.chef', 'head', 'Koksmuts', 9),
  I('head.rainbowcap', 'head', 'Regenboogpet', 12), I('head.butterflies', 'head', 'Vlinderspeldjes', 8),
  I('eyes.star', 'eyes', 'Sterrenbril', 6), I('eyes.sun', 'eyes', 'Zonnebril', 8), I('eyes.heart', 'eyes', 'Hartjesbril', 8),
  I('eyes.round', 'eyes', 'Ronde bril', 5), I('eyes.mask', 'eyes', 'Superheldenmasker', 10),
  I('neck.scarf', 'neck', 'Warme sjaal', 6), I('neck.bowtie', 'neck', 'Vlinderstrik', 5), I('neck.necklace', 'neck', 'Kralenketting', 7),
  I('neck.medal', 'neck', 'Gouden medaille', 14), I('neck.bell', 'neck', 'Belletje', 4),
  I('back.rainbowwings', 'back', 'Regenboogvleugels', 14), I('back.angelwings', 'back', 'Engelenvleugels', 12),
  I('back.butterflywings', 'back', 'Vlindervleugels', 12), I('back.cape', 'back', 'Tovercape', 10), I('back.backpack', 'back', 'Rugzakje', 8),
  I('back.saddle', 'back', 'Gouden zadel', 9),
  I('body.sweater', 'body', 'Warme trui', 8), I('body.dress', 'body', 'Prinsessenjurk', 12), I('body.blanket', 'body', 'Sterrendeken', 7),
  I('body.vest', 'body', 'Stoer vestje', 8), I('body.tutu', 'body', 'Ballettutu', 10),
  I('tail.ribbon', 'tail', 'Strik in de staart', 4), I('tail.stars', 'tail', 'Sterrenstaart', 9), I('tail.rainbow', 'tail', 'Regenboogstaart', 11),
  I('tail.flower', 'tail', 'Bloemenstaart', 7),
  I('colour.white', 'colour', 'Wit', 0, true), I('colour.pink', 'colour', 'Roze', 3), I('colour.lilac', 'colour', 'Lila', 3), I('colour.sky', 'colour', 'Hemelsblauw', 3),
  I('colour.mint', 'colour', 'Mint', 4), I('colour.yellow', 'colour', 'Zonnegeel', 4), I('colour.peach', 'colour', 'Perzik', 4), I('colour.gold', 'colour', 'Goud', 10),
];
export const COAT_COLOURS: Record<string, string> = {
  white: '#ffffff', pink: '#ffd6e8', lilac: '#e6d4ff', sky: '#cfeaff', mint: '#cdf5e0', yellow: '#fff1b8', peach: '#ffddc2', gold: '#ffe48a',
};

/** Collectable unicorns: unicorn k (1..24) can be hatched once the child has earned UNICORN_AT[k-1] stars in total. */
export const UNICORN_COUNT = 24;
export const UNICORN_AT: number[] = Array.from({ length: UNICORN_COUNT }, (_, i) => Math.round(12 + i * 14 + i * i * 0.6));
export const UNICORN_DESIGNS = (() => {
  const body = ['#ffffff', '#ffe0ef', '#e3d4ff', '#d4ecff', '#d6f7e6', '#fff0b8', '#ffdcc4', '#f1e0ff'];
  const mane = ['#ff6fa8', '#8f6bff', '#34b6ff', '#ffb02e', '#3ed598', '#ff7d5c'];
  const patterns = ['none', 'spots', 'stars', 'stripes', 'hearts', 'none'];
  return Array.from({ length: UNICORN_COUNT }, (_, i) => ({
    id: 'u' + (i + 1),
    body: body[(i * 3) % body.length],
    mane: mane[i % mane.length],
    mane2: mane[(i + 2) % mane.length],
    maneStyle: i % 3,
    pattern: patterns[(i * 5 + Math.floor(i / 6)) % patterns.length],
    horn: i % 4 === 0 ? '#ffd35c' : i % 4 === 1 ? '#ff9ad0' : i % 4 === 2 ? '#9be7ff' : '#c9a6ff',
    patternColour: mane[(i + 3) % mane.length],
  }));
})();
export const UNICORN_NAMES_SUGGEST = ['Sterretje', 'Fluffie', 'Bloempje', 'Wolkje', 'Zonnetje', 'Knuffel', 'Parel', 'Kiekeboe'];

export const GARDEN_PIECES: { id: string; name: string }[] = [
  { id: 'flower.red', name: 'Rode bloem' }, { id: 'flower.yellow', name: 'Gele bloem' }, { id: 'flower.blue', name: 'Blauwe bloem' },
  { id: 'flower.pink', name: 'Roze bloem' }, { id: 'tree.round', name: 'Boom' }, { id: 'tree.apple', name: 'Appelboom' },
  { id: 'mushroom', name: 'Paddenstoel' }, { id: 'rainbow', name: 'Regenboog' }, { id: 'cloud', name: 'Wolkje' }, { id: 'sun', name: 'Zon' },
  { id: 'butterfly', name: 'Vlinder' }, { id: 'fence', name: 'Hekje' }, { id: 'pond', name: 'Vijver' }, { id: 'bush', name: 'Struik' },
  { id: 'star', name: 'Ster' }, { id: 'house', name: 'Huisje' }, { id: 'bee', name: 'Bij' }, { id: 'bench', name: 'Bankje' },
];

export const RAINBOW_COLOURS = ['#ff4d4d', '#ff9a3c', '#ffd93d', '#4cd964', '#35b8ff', '#5b6bff', '#b46bff'];
/** number of mastery entries in box >= 3 needed for each rainbow colour */
export const RAINBOW_AT = [4, 12, 26, 48, 80, 125, 180];
