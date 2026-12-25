import { COAT_COLOURS } from '@/core/catalog';
import { useStore } from '@/core/store';
import { ITEM_ART } from './sparkyItems';

export type Mood = 'idle' | 'happy' | 'think' | 'cheer' | 'sleep';
export type Outfit = Record<string, string>;

export interface SparkyProps {
  mood?: Mood;
  /** slot -> item id. Defaults to what the child wears (from the save data). */
  outfit?: Outfit;
  /** coat colour name from catalog COAT_COLOURS. Defaults to the child's choice. */
  colour?: string;
  class?: string;
  /** no idle animation (used in lists) */
  still?: boolean;
}

/** Sparky the unicorn. Pure SVG, animated with transform only. Wears accessories by slot: head, eyes, neck, back, body, tail, colour. */
export function Sparky(p: SparkyProps) {
  const d = useStore();
  const mood = p.mood || 'idle';
  const worn = p.outfit || d.rewards.worn;
  const colour = COAT_COLOURS[p.colour || d.rewards.colour] || '#ffffff';
  const stroke = '#cdbcf5';
  const art = (layer: string) => {
    const out = [];
    for (const slot of Object.keys(worn)) {
      const id = worn[slot];
      const a = ITEM_ART[id];
      if (a && a.layer === layer) out.push(<g key={id}>{a.node}</g>);
    }
    return out;
  };
  const happy = mood === 'happy' || mood === 'cheer';
  const hiddenEyes = !!worn.eyes && (worn.eyes === 'eyes.mask');
  return (
    <svg class={'rb-sparky mood-' + mood + (p.still ? ' is-still' : '') + ' ' + (p.class || '')} viewBox="0 0 200 200" aria-hidden="true" data-mood={mood}>
      <defs>
        <linearGradient id="spHorn" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffb02e" /><stop offset="1" stop-color="#fff0a0" /></linearGradient>
      </defs>
      <g class="sp-bob">
        {art('behind')}
        {/* tail */}
        <g class="sp-tail">
          <path d="M132 150 C170 160 188 128 172 100 C168 120 156 128 140 128Z" fill="#ff6fa8" />
          <path d="M136 146 C166 152 180 128 170 108" fill="none" stroke="#8f6bff" stroke-width="6" stroke-linecap="round" />
          <path d="M138 140 C158 142 168 128 164 116" fill="none" stroke="#35b8ff" stroke-width="5" stroke-linecap="round" />
        </g>
        {/* legs */}
        <g fill={colour} stroke={stroke} stroke-width="3">
          <rect x="66" y="160" width="17" height="28" rx="8" />
          <rect x="87" y="164" width="17" height="26" rx="8" />
          <rect x="105" y="164" width="17" height="26" rx="8" />
          <rect x="125" y="160" width="17" height="28" rx="8" />
        </g>
        <g fill="#ffd23f">
          <rect x="67" y="181" width="15" height="7" rx="3.5" /><rect x="88" y="183" width="15" height="7" rx="3.5" />
          <rect x="106" y="183" width="15" height="7" rx="3.5" /><rect x="126" y="181" width="15" height="7" rx="3.5" />
        </g>
        {/* body */}
        <ellipse cx="102" cy="150" rx="42" ry="29" fill={colour} stroke={stroke} stroke-width="3" />
        {art('body')}
        {/* mane behind head */}
        <g class="sp-mane">
          <path d="M66 62 C40 64 30 96 44 116 C34 124 40 142 60 140 C62 130 64 110 72 100Z" fill="#ff6fa8" />
          <path d="M62 70 C46 76 42 98 52 112" fill="none" stroke="#8f6bff" stroke-width="7" stroke-linecap="round" />
          <path d="M60 96 C48 104 48 124 58 130" fill="none" stroke="#35b8ff" stroke-width="6" stroke-linecap="round" />
        </g>
        {/* ears */}
        <path d="M68 60 L62 30 Q76 32 88 52Z" fill={colour} stroke={stroke} stroke-width="3" stroke-linejoin="round" />
        <path d="M69 54 L66 38 Q74 40 82 52Z" fill="#ffc4e3" />
        <path d="M132 60 L138 30 Q124 32 112 52Z" fill={colour} stroke={stroke} stroke-width="3" stroke-linejoin="round" />
        <path d="M131 54 L134 38 Q126 40 118 52Z" fill="#ffc4e3" />
        {/* horn */}
        <path d="M100 4 L89 56 L111 56Z" fill="url(#spHorn)" stroke="#e0a800" stroke-width="3" stroke-linejoin="round" />
        <path d="M95 36 L106 30 M92 46 L109 40 M97 24 L104 21" stroke="#e0a800" stroke-width="2.5" stroke-linecap="round" />
        {/* head */}
        <ellipse cx="100" cy="88" rx="42" ry="38" fill={colour} stroke={stroke} stroke-width="3" />
        {/* fringe */}
        <path d="M62 78 C64 58 84 50 100 54 C116 50 136 58 138 78 C128 62 118 66 110 72 C106 64 98 62 92 70 C86 62 72 64 62 78Z" fill="#ff6fa8" />
        <path d="M70 72 C78 62 90 60 98 62" fill="none" stroke="#8f6bff" stroke-width="4" stroke-linecap="round" />
        {/* face */}
        <ellipse cx="72" cy="104" rx="9" ry="6.5" fill="#ff9ac4" opacity="0.55" />
        <ellipse cx="128" cy="104" rx="9" ry="6.5" fill="#ff9ac4" opacity="0.55" />
        <ellipse cx="100" cy="108" rx="15" ry="11" fill="#ffe9f4" />
        <circle cx="94" cy="107" r="1.8" fill="#d94a85" /><circle cx="106" cy="107" r="1.8" fill="#d94a85" />
        {!hiddenEyes && eyes(mood, happy)}
        {mouth(mood)}
        {art('head')}
        {mood === 'cheer' ? <g class="sp-sparks">{spark(32, 44)}{spark(170, 40)}{spark(24, 100)}{spark(178, 96)}</g> : null}
        {mood === 'think' ? <g class="sp-think"><circle cx="150" cy="40" r="3" fill="#b9a8f0" /><circle cx="160" cy="28" r="5" fill="#b9a8f0" /><text x="172" y="22" font-family="Fredoka, sans-serif" font-size="26" font-weight="700" fill="#7a5cff">?</text></g> : null}
        {mood === 'sleep' ? <g class="sp-zzz"><text x="140" y="44" font-family="Fredoka, sans-serif" font-size="22" font-weight="700" fill="#7a5cff">z</text><text x="156" y="30" font-family="Fredoka, sans-serif" font-size="16" font-weight="700" fill="#9d86ff">z</text></g> : null}
      </g>
    </svg>
  );
}

function spark(x: number, y: number) {
  return <g transform={`translate(${x} ${y})`}><path d="M0 -9 L2.5 -2.5 L9 0 L2.5 2.5 L0 9 L-2.5 2.5 L-9 0 L-2.5 -2.5Z" fill="#ffd23f" /></g>;
}

function eyes(mood: Mood, happy: boolean) {
  if (mood === 'sleep') {
    return <g fill="none" stroke="#3a2a6a" stroke-width="4" stroke-linecap="round"><path d="M76 90 Q84 96 92 90" /><path d="M108 90 Q116 96 124 90" /></g>;
  }
  if (happy) {
    return <g fill="none" stroke="#3a2a6a" stroke-width="4.5" stroke-linecap="round"><path d="M75 94 Q84 82 93 94" /><path d="M107 94 Q116 82 125 94" /></g>;
  }
  const dx = mood === 'think' ? 3 : 0, dy = mood === 'think' ? -3 : 0;
  return (
    <g class="sp-eyes">
      <g class="sp-eye"><ellipse cx="84" cy="90" rx="9" ry="11" fill="#fff" /><ellipse cx={84 + dx} cy={91 + dy} rx="6.5" ry="8.5" fill="#3a2a6a" /><circle cx={86 + dx} cy={87 + dy} r="2.6" fill="#fff" /></g>
      <g class="sp-eye"><ellipse cx="116" cy="90" rx="9" ry="11" fill="#fff" /><ellipse cx={116 + dx} cy={91 + dy} rx="6.5" ry="8.5" fill="#3a2a6a" /><circle cx={118 + dx} cy={87 + dy} r="2.6" fill="#fff" /></g>
    </g>
  );
}

function mouth(mood: Mood) {
  if (mood === 'happy' || mood === 'cheer') {
    return <g><path d="M90 114 Q100 130 110 114Z" fill="#c4326d" stroke="#c4326d" stroke-width="2.5" stroke-linejoin="round" /><path d="M95 121 Q100 125 105 121 Q100 118 95 121Z" fill="#ff7fa8" /></g>;
  }
  if (mood === 'think') return <ellipse cx="100" cy="119" rx="4" ry="3.5" fill="#c4326d" />;
  if (mood === 'sleep') return <path d="M95 118 Q100 121 105 118" fill="none" stroke="#c4326d" stroke-width="3" stroke-linecap="round" />;
  return <path d="M92 115 Q100 124 108 115" fill="none" stroke="#c4326d" stroke-width="3.5" stroke-linecap="round" />;
}
