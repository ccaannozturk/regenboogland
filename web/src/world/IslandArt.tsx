import type { JSX } from 'preact';
import type { IslandId } from '@/core/types';

/** Illustrated islands, viewBox 0 0 320 250. Drawn with simple shapes and soft gradients. */
const Base = (p: { id: string; top: string; side: string; edge: string }) => (
  <g>
    <defs>
      <linearGradient id={'ig-' + p.id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={p.top} /><stop offset="1" stop-color={p.side} /></linearGradient>
    </defs>
    <ellipse cx="160" cy="214" rx="146" ry="26" fill="#2b7fc7" opacity="0.22" />
    <path d="M24 170 Q20 214 160 222 Q300 214 296 170 Z" fill={p.edge} />
    <ellipse cx="160" cy="168" rx="140" ry="52" fill={'url(#ig-' + p.id + ')'} />
    <ellipse cx="160" cy="160" rx="120" ry="38" fill="#fff" opacity="0.14" />
  </g>
);

const Tree = (x: number, y: number, s = 1, c = '#3fb76e') => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-5" y="-4" width="10" height="26" rx="4" fill="#a8693a" />
    <circle cx="0" cy="-20" r="24" fill={c} /><circle cx="-14" cy="-8" r="15" fill={c} /><circle cx="15" cy="-8" r="15" fill={c} />
    <circle cx="-7" cy="-27" r="6" fill="#fff" opacity="0.22" />
  </g>
);
const Flower = (x: number, y: number, c: string, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-1.5" y="0" width="3" height="16" fill="#2f9d5c" />
    {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 6} cy={Math.sin((a * Math.PI) / 180) * 6} r="5" fill={c} />)}
    <circle r="4" fill="#fff4b0" />
  </g>
);

export const ART: Record<IslandId, () => JSX.Element> = {
  letters: () => (
    <g>
      <Base id="l" top="#8be59a" side="#46b46f" edge="#8b5a2b" />
      {Tree(70, 150, 1)}{Tree(255, 148, 0.9, '#52c97a')}{Tree(222, 120, 0.7, '#3fb76e')}
      <g transform="translate(150 70)">
        <rect x="-4" y="40" width="8" height="64" rx="3" fill="#a8693a" />
        <rect x="-44" y="-4" width="88" height="62" rx="14" fill="#fffdf8" stroke="#e5d9ff" stroke-width="4" />
        <text x="0" y="46" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="58" fill="#6a50e0">A</text>
      </g>
      <g transform="translate(110 178)"><ellipse rx="12" ry="8" fill="#ff6f6f" /><rect x="-3" y="2" width="6" height="9" fill="#fff" /><circle cx="-4" cy="-2" r="2" fill="#fff" /><circle cx="4" cy="-3" r="1.6" fill="#fff" /></g>
      {Flower(205, 178, '#ff9ac4', 0.8)}{Flower(190, 190, '#ffd23f', 0.7)}
    </g>
  ),
  writing: () => (
    <g>
      <Base id="w" top="#ffeab8" side="#f5c779" edge="#c98d4a" />
      <g transform="translate(70 120)">
        <rect x="-4" y="0" width="8" height="52" rx="4" fill="#a8693a" transform="rotate(-4)" />
        <path d="M0 4 Q-34 -12 -48 8 Q-22 -2 -4 8Z M0 4 Q34 -12 48 8 Q22 -2 4 8Z M0 2 Q-6 -30 -30 -34 Q-6 -22 2 0Z M0 2 Q8 -30 32 -30 Q8 -20 -2 0Z" fill="#3fb76e" />
      </g>
      <g transform="translate(190 60) rotate(28)">
        <rect x="-14" y="0" width="28" height="104" rx="4" fill="#ffd23f" stroke="#d9a400" stroke-width="3" />
        <rect x="-14" y="0" width="28" height="16" fill="#ff7a9c" /><rect x="-14" y="14" width="28" height="6" fill="#c9c9d6" />
        <path d="M-14 104 L0 134 L14 104Z" fill="#f6d8a8" /><path d="M-5 124 L0 134 L5 124Z" fill="#3a2a6a" />
      </g>
      <path d="M100 190 q14 -18 28 0 t28 0 t28 0" fill="none" stroke="#e0a64b" stroke-width="6" stroke-linecap="round" />
      <circle cx="240" cy="176" r="9" fill="#ff9ac4" /><path d="M231 176 l9 -12 l9 12 z" fill="#ff7aa6" />
    </g>
  ),
  reading: () => (
    <g>
      <Base id="r" top="#bba9ff" side="#8c78ec" edge="#5f48c4" />
      <path d="M90 168 L160 38 L230 168Z" fill="#7a63e8" /><path d="M160 38 L198 112 L172 100 L160 118 L146 98 L122 112Z" fill="#fff" />
      <path d="M160 38 L230 168 L196 168 L160 96Z" fill="#6a50e0" opacity="0.5" />
      <g transform="translate(160 26)"><path d="M0 0 L-34 10 L-34 -16 L0 -8Z" fill="#fffdf8" stroke="#6a50e0" stroke-width="3" stroke-linejoin="round" /><path d="M0 0 L34 10 L34 -16 L0 -8Z" fill="#fffdf8" stroke="#6a50e0" stroke-width="3" stroke-linejoin="round" /><path d="M-26 -8 L-8 -3 M-26 0 L-8 5 M8 -3 L26 -8 M8 5 L26 0" stroke="#bba9ff" stroke-width="3" stroke-linecap="round" /></g>
      {Tree(60, 160, 0.8, '#5fd08a')}{Tree(262, 158, 0.8, '#5fd08a')}
      <path d="M150 190 Q160 170 168 150 Q176 130 170 112" fill="none" stroke="#f1e6ff" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 12" />
    </g>
  ),
  music: () => (
    <g>
      <Base id="m" top="#8ee0ff" side="#4fb3ec" edge="#2a7fb8" />
      <ellipse cx="160" cy="170" rx="86" ry="28" fill="#c9f0ff" opacity="0.8" />
      <g transform="translate(160 70)">
        <rect x="-70" y="0" width="140" height="70" rx="10" fill="#fffdf8" stroke="#2a7fb8" stroke-width="4" />
        {[-52, -35, -18, 0, 18, 35, 52].map((x) => <line key={x} x1={x} y1="30" x2={x} y2="70" stroke="#d9cdf7" stroke-width="2" />)}
        {[-43, -26, 9, 26, 43].map((x) => <rect key={x} x={x - 6} y="0" width="12" height="42" rx="3" fill="#3a2a6a" />)}
      </g>
      <g fill="#7a5cff"><g transform="translate(60 56)"><ellipse rx="9" ry="7" transform="rotate(-20)" /><rect x="6" y="-30" width="3.5" height="30" /></g>
      <g transform="translate(262 44)" fill="#ff6fa8"><ellipse rx="9" ry="7" transform="rotate(-20)" /><rect x="6" y="-30" width="3.5" height="30" /><path d="M9 -30 q14 4 10 18" fill="none" stroke="#ff6fa8" stroke-width="4" /></g></g>
      <path d="M40 196 q14 -10 28 0 t28 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.8" />
    </g>
  ),
  numbers: () => (
    <g>
      <Base id="n" top="#ffc2d9" side="#ff94b8" edge="#c95c85" />
      <g transform="translate(160 0)">
        <rect x="-60" y="82" width="120" height="82" fill="#fff0f6" stroke="#e0568a" stroke-width="4" />
        {[-76, 76].map((x) => <g key={x} transform={`translate(${x} 0)`}><rect x="-22" y="58" width="44" height="106" fill="#ffe0ec" stroke="#e0568a" stroke-width="4" /><path d="M-28 58 L0 22 L28 58Z" fill="#ff6fa8" stroke="#e0568a" stroke-width="4" stroke-linejoin="round" /><rect x="-7" y="84" width="14" height="22" rx="7" fill="#7a5cff" /></g>)}
        <rect x="-26" y="38" width="52" height="46" fill="#ffe0ec" stroke="#e0568a" stroke-width="4" /><path d="M-32 38 L0 -6 L32 38Z" fill="#7a5cff" stroke="#5238d6" stroke-width="4" stroke-linejoin="round" />
        <path d="M0 -6 L0 -30" stroke="#5238d6" stroke-width="3" /><path d="M0 -30 L26 -22 L0 -14Z" fill="#ffd23f" />
        <path d="M-18 164 L-18 130 Q0 108 18 130 L18 164Z" fill="#a8693a" />
        <text x="0" y="72" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="30" fill="#e0568a">123</text>
      </g>
    </g>
  ),
  words: () => (
    <g>
      <Base id="o" top="#b8f08a" side="#6fcf5e" edge="#5b8c34" />
      <path d="M44 168 h232" stroke="#fffdf8" stroke-width="6" stroke-linecap="round" />
      {[56, 92, 128, 164, 200, 236].map((x) => <g key={x}><rect x={x - 6} y="140" width="12" height="40" rx="5" fill="#fffdf8" stroke="#e0d6c0" stroke-width="2" /></g>)}
      {Flower(70, 120, '#ff6fa8', 1.2)}{Flower(118, 112, '#ffd23f', 1.1)}{Flower(206, 116, '#7a5cff', 1.2)}{Flower(252, 124, '#35b8ff', 1.1)}
      <g transform="translate(160 40)"><rect x="-3" y="30" width="6" height="86" fill="#3fb76e" /><circle r="30" fill="#ffd23f" />{[0, 40, 80, 120, 160, 200, 240, 280, 320].map((a) => <ellipse key={a} cx="0" cy="-38" rx="7" ry="12" fill="#ffb02e" transform={`rotate(${a})`} />)}<circle r="17" fill="#a8693a" /><circle r="10" fill="#8b5a2b" /></g>
      <g transform="translate(250 196)"><path d="M-14 -16 h28 l-4 24 h-20z" fill="#35b8ff" /><path d="M14 -10 l16 -8" stroke="#35b8ff" stroke-width="5" stroke-linecap="round" /></g>
      <g transform="translate(110 70)"><ellipse cx="-6" cy="0" rx="8" ry="11" fill="#ff9a3c" transform="rotate(-25)" /><ellipse cx="6" cy="0" rx="8" ry="11" fill="#ff9a3c" transform="rotate(25)" /><rect x="-1" y="-8" width="2" height="16" fill="#3a2a6a" /></g>
    </g>
  ),
};

export function IslandArt(p: { id: IslandId; class?: string }) {
  const A = ART[p.id];
  return <svg class={'rb-island-art ' + (p.class || '')} viewBox="0 0 320 250" aria-hidden="true"><A /></svg>;
}
