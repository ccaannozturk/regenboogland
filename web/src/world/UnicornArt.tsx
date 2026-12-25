import { UNICORN_DESIGNS } from '@/core/catalog';

type Design = (typeof UNICORN_DESIGNS)[number];
let uid = 0;

function pattern(kind: string, col: string) {
  const dots: [number, number][] = [[70, 100], [100, 118], [128, 96], [86, 80], [112, 76], [58, 120], [140, 114]];
  switch (kind) {
    case 'spots': return <g fill={col} opacity="0.55">{dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={7 + (i % 3)} />)}</g>;
    case 'stars': return <g fill={col} opacity="0.7">{dots.map(([x, y], i) => <path key={i} transform={`translate(${x} ${y}) scale(${0.8 + (i % 3) * 0.2})`} d="M0 -9 L2.6 -2.8 L9 -2.4 L4 1.8 L5.6 8.2 L0 4.6 L-5.6 8.2 L-4 1.8 L-9 -2.4 L-2.6 -2.8Z" />)}</g>;
    case 'hearts': return <g fill={col} opacity="0.65">{dots.map(([x, y], i) => <path key={i} transform={`translate(${x} ${y}) scale(${0.7 + (i % 3) * 0.15})`} d="M0 8 C-14 -2 -8 -12 0 -5 C8 -12 14 -2 0 8Z" />)}</g>;
    case 'stripes': return <g stroke={col} stroke-width="7" opacity="0.5" stroke-linecap="round">{[52, 72, 92, 112, 132].map((x) => <path key={x} d={`M${x} 78 Q${x + 6} 100 ${x - 2} 128`} fill="none" />)}</g>;
    default: return null;
  }
}

/** One parametric unicorn (side view): colours, pattern, mane style and horn colour come from the design. */
export function UnicornArt(p: { design?: Design; id?: string; class?: string; egg?: boolean }) {
  const d = p.design || (UNICORN_DESIGNS.find((x) => x.id === p.id) as Design) || UNICORN_DESIGNS[0];
  const id = 'uc' + ++uid;
  const stroke = 'rgba(58,42,106,0.28)';
  const mane = (
    d.maneStyle === 0 ? (
      <g><path d="M150 34 C124 30 110 56 118 86 C108 80 102 96 112 112 C118 84 134 66 156 58Z" fill={d.mane} /><path d="M146 40 C128 40 120 60 124 80" fill="none" stroke={d.mane2} stroke-width="6" stroke-linecap="round" /></g>
    ) : d.maneStyle === 1 ? (
      <g>{[[148, 38, 12], [134, 50, 13], [126, 66, 13], [122, 82, 12], [124, 98, 10]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? d.mane2 : d.mane} />)}</g>
    ) : (
      <g><path d="M152 32 L140 22 L138 40 L126 34 L128 52 L114 48 L122 66 L108 66 L120 82 L108 88 L124 104 L134 80 L152 58Z" fill={d.mane} /><path d="M140 22 L138 40 L126 34 L128 52" fill="none" stroke={d.mane2} stroke-width="4" stroke-linejoin="round" /></g>
    )
  );
  return (
    <svg class={'rb-unicorn ' + (p.class || '')} viewBox="0 0 200 170" aria-hidden="true">
      <defs><clipPath id={id}><ellipse cx="100" cy="112" rx="56" ry="34" /></clipPath><linearGradient id={id + 'h'} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color={d.horn} /><stop offset="1" stop-color="#fffbe0" /></linearGradient></defs>
      <ellipse cx="100" cy="162" rx="64" ry="7" fill="rgba(58,42,106,0.12)" />
      {/* tail */}
      <path d="M46 104 C14 96 8 132 26 146 C22 128 36 120 52 124Z" fill={d.mane} /><path d="M46 108 C24 108 18 130 28 142" fill="none" stroke={d.mane2} stroke-width="5" stroke-linecap="round" />
      {/* back legs */}
      <g fill={d.body} stroke={stroke} stroke-width="2.5"><rect x="58" y="124" width="16" height="32" rx="8" /><rect x="128" y="124" width="16" height="32" rx="8" /></g>
      <ellipse cx="100" cy="112" rx="58" ry="36" fill={d.body} stroke={stroke} stroke-width="3" />
      <g clip-path={`url(#${id})`}>{pattern(d.pattern, d.patternColour)}</g>
      <g fill={d.body} stroke={stroke} stroke-width="2.5"><rect x="78" y="128" width="16" height="30" rx="8" /><rect x="108" y="128" width="16" height="30" rx="8" /></g>
      <g fill={d.horn} opacity="0.95"><rect x="59" y="149" width="14" height="7" rx="3.5" /><rect x="129" y="149" width="14" height="7" rx="3.5" /><rect x="79" y="151" width="14" height="7" rx="3.5" /><rect x="109" y="151" width="14" height="7" rx="3.5" /></g>
      {/* neck and head */}
      <path d="M128 96 C140 78 142 58 146 42 L176 52 C186 62 184 84 168 94 C156 104 140 110 128 104Z" fill={d.body} stroke={stroke} stroke-width="3" stroke-linejoin="round" />
      {mane}
      <ellipse cx="160" cy="62" rx="26" ry="22" fill={d.body} stroke={stroke} stroke-width="3" />
      <path d="M142 42 L136 22 L154 38Z" fill={d.body} stroke={stroke} stroke-width="2.5" stroke-linejoin="round" /><path d="M142 40 L139 29 L149 38Z" fill="#ffc4e3" />
      <path d="M164 42 L176 4 L180 44Z" fill={`url(#${id}h)`} stroke="#e0a800" stroke-width="2.5" stroke-linejoin="round" />
      <path d="M170 28 L178 25 M169 36 L179 32" stroke="#e0a800" stroke-width="2" stroke-linecap="round" />
      <ellipse cx="176" cy="72" rx="12" ry="9" fill="#ffe9f4" /><circle cx="180" cy="71" r="1.6" fill="#d94a85" />
      <ellipse cx="156" cy="62" rx="5.5" ry="7" fill="#3a2a6a" /><circle cx="158" cy="59" r="2" fill="#fff" />
      <ellipse cx="150" cy="74" rx="6" ry="4.4" fill="#ff9ac4" opacity="0.55" />
      <path d="M170 79 Q177 83 183 78" fill="none" stroke="#c4326d" stroke-width="2.6" stroke-linecap="round" />
    </svg>
  );
}

export function Egg(p: { class?: string; wobble?: boolean }) {
  return (
    <svg class={'rb-egg ' + (p.wobble ? 'is-wobble ' : '') + (p.class || '')} viewBox="0 0 120 150" aria-hidden="true">
      <path d="M60 6 C22 6 6 66 14 100 C22 132 44 146 60 146 C76 146 98 132 106 100 C114 66 98 6 60 6Z" fill="#fffdf8" stroke="#d9cdf7" stroke-width="4" />
      <path d="M20 78 Q38 66 54 80 T88 80 T104 76" fill="none" stroke="#ff9ac4" stroke-width="7" stroke-linecap="round" />
      <path d="M16 100 Q40 90 60 102 T104 98" fill="none" stroke="#8f6bff" stroke-width="7" stroke-linecap="round" />
      <circle cx="40" cy="44" r="7" fill="#ffd23f" /><circle cx="76" cy="38" r="5" fill="#35b8ff" /><circle cx="84" cy="116" r="6" fill="#3ed598" /><circle cx="34" cy="122" r="5" fill="#ff6fa8" />
    </svg>
  );
}
