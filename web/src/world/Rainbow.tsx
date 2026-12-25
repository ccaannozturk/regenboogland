import { RAINBOW_COLOURS } from '@/core/catalog';

/** Seven arcs. `restored` of them are in colour, the rest are pale and wait. */
export function RainbowArcs(p: { restored: number; cx: number; cy: number; r: number; w: number; pop?: number }) {
  return (
    <g class="rb-rainbow">
      {RAINBOW_COLOURS.map((c, i) => {
        const r = p.r - i * p.w;
        const on = i < p.restored;
        return (
          <path key={c} d={`M${p.cx - r} ${p.cy} A${r} ${r} 0 0 1 ${p.cx + r} ${p.cy}`} fill="none" stroke={on ? c : '#dcd6ee'} stroke-width={p.w + 0.6}
            opacity={on ? 1 : 0.65} class={p.pop === i ? 'rb-rainbow-pop' : ''} stroke-linecap="butt" />
        );
      })}
    </g>
  );
}
