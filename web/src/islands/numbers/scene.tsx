import { useEffect, useRef } from 'preact/hooks';
import { normHour } from './kit';
import type { Denom } from './kit';

/** Subtle decorative castle-by-the-rainbow silhouette shown behind Telkasteel games. */
export function CastleBackdrop() {
  return (
    <div class="nu-backdrop" aria-hidden="true">
      <svg viewBox="0 0 960 220" preserveAspectRatio="xMidYMax slice" class="nu-backdrop-svg">
        {/* pastel rainbow arc */}
        <path d="M 80 220 A 400 320 0 0 1 880 220" fill="none" stroke="#ff99c0" stroke-width="18" opacity="0.24" />
        <path d="M 98 220 A 382 302 0 0 1 862 220" fill="none" stroke="#ffd87a" stroke-width="18" opacity="0.24" />
        <path d="M 116 220 A 364 284 0 0 1 844 220" fill="none" stroke="#8ce6b8" stroke-width="18" opacity="0.24" />
        <path d="M 134 220 A 346 266 0 0 1 826 220" fill="none" stroke="#8cd3ff" stroke-width="18" opacity="0.24" />
        <path d="M 152 220 A 328 248 0 0 1 808 220" fill="none" stroke="#c3a6ff" stroke-width="18" opacity="0.24" />
        {/* distant castle silhouette on left */}
        <g fill="#f5b8d1" opacity="0.45">
          <rect x="46" y="135" width="44" height="85" rx="4" />
          <polygon points="40,137 68,94 96,137" />
          <rect x="86" y="158" width="60" height="62" />
          <rect x="86" y="148" width="12" height="12" />
          <rect x="110" y="148" width="12" height="12" />
          <rect x="134" y="148" width="12" height="12" />
          <rect x="142" y="128" width="38" height="92" rx="4" />
          <polygon points="136,130 161,88 186,130" />
          <path d="M68 94 V78 M68 78 L86 83 L68 89" fill="#ff7aac" stroke="#e0568a" stroke-width="2" />
        </g>
        {/* distant castle turret on right */}
        <g fill="#f5b8d1" opacity="0.42">
          <rect x="822" y="124" width="48" height="96" rx="4" />
          <polygon points="814,126 846,80 878,126" />
          <rect x="786" y="156" width="42" height="64" />
          <rect x="866" y="150" width="46" height="70" />
          <polygon points="862,152 889,112 916,152" />
          <path d="M846 80 V64 M846 64 L864 69 L846 75" fill="#ffd23f" stroke="#e0a800" stroke-width="2" />
        </g>
      </svg>
    </div>
  );
}

/* ======================= Flash visuals: dice, dots, tenframe, fingers ======================= */

const DICE_PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export function DiceFace(p: { value: number }) {
  const pips = DICE_PIPS[Math.max(1, Math.min(6, p.value))] || DICE_PIPS[1];
  return (
    <svg viewBox="0 0 100 100" class="nu-flash-dice" aria-label={p.value + ' ogen'}>
      <rect x="4" y="4" width="92" height="92" rx="18" fill="#ffffff" stroke="#c9b6f0" stroke-width="5" />
      {pips.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="10.5" fill="#5238d6" />
      ))}
    </svg>
  );
}

export function DotCluster(p: { value: number }) {
  const n = Math.max(0, Math.min(12, p.value));
  const cols = n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const w = 240;
  const h = Math.max(110, rows * 52 + 24);
  const dx = w / (cols + 1);
  const dy = h / (rows + 1);
  const dots: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const itemsInRow = r === rows - 1 ? n - r * cols : cols;
    const offsetX = (cols - itemsInRow) * dx * 0.5;
    dots.push({ x: offsetX + dx * (c + 1), y: dy * (r + 1) });
  }
  return (
    <svg viewBox={'0 0 ' + w + ' ' + h} class="nu-flash-dots" aria-label={n + ' stippen'}>
      {dots.map((d, i) => (
        <g key={i}>
          <circle cx={d.x} cy={d.y} r="18" fill={i % 2 === 0 ? '#ff6fa8' : '#7a5cff'} />
          <circle cx={d.x - 5} cy={d.y - 5} r="5" fill="#ffffff" opacity="0.45" />
        </g>
      ))}
    </svg>
  );
}

export function TenFrame(p: { value: number }) {
  const n = Math.max(0, Math.min(12, p.value));
  const cells = 10;
  const extra = Math.max(0, n - 10);
  return (
    <div class="nu-tenframes">
      <svg viewBox="0 0 260 110" class="nu-flash-tf" aria-label={n + ' stippen in tienveld'}>
        <rect x="4" y="4" width="252" height="102" rx="14" fill="#fffdf8" stroke="#7a5cff" stroke-width="5" />
        {[1, 2, 3, 4].map((k) => (
          <line key={'v' + k} x1={4 + k * 50.4} y1="4" x2={4 + k * 50.4} y2="106" stroke="#d8ccf7" stroke-width="3" />
        ))}
        <line x1="4" y1="55" x2="256" y2="55" stroke="#d8ccf7" stroke-width="3" />
        {Array.from({ length: Math.min(n, cells) }, (_, i) => {
          const col = i % 5;
          const row = Math.floor(i / 5);
          const cx = 29.2 + col * 50.4;
          const cy = 29.5 + row * 51;
          return <circle key={i} cx={cx} cy={cy} r="17" fill={row === 0 ? '#ff6fa8' : '#35b8ff'} />;
        })}
      </svg>
      {extra > 0 ? (
        <svg viewBox="0 0 110 60" class="nu-flash-tf-extra" aria-hidden="true">
          <rect x="4" y="4" width="102" height="52" rx="12" fill="#fffdf8" stroke="#3ed598" stroke-width="4" />
          <line x1="55" y1="4" x2="55" y2="56" stroke="#c0f0db" stroke-width="3" />
          {Array.from({ length: extra }, (_, i) => (
            <circle key={i} cx={29.5 + i * 51} cy="30" r="15" fill="#3ed598" />
          ))}
        </svg>
      ) : null}
    </div>
  );
}

/** Cute single hand showing 0..5 fingers up (left or right). */
function HandSvg(p: { count: number; flip?: boolean }) {
  const n = Math.max(0, Math.min(5, p.count));
  // order fingers show up naturally: 1=index, 2=+middle, 3=+ring, 4=+pinky, 5=+thumb
  const up = {
    index: n >= 1,
    middle: n >= 2,
    ring: n >= 3,
    pinky: n >= 4,
    thumb: n >= 5,
  };
  return (
    <svg
      viewBox="0 0 120 140"
      class="nu-flash-hand"
      style={p.flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      {/* thumb */}
      {up.thumb ? (
        <rect x="10" y="64" width="22" height="44" rx="11" fill="#ffd9b3" stroke="#d99f72" stroke-width="3" transform="rotate(-32 21 86)" />
      ) : (
        <rect x="24" y="76" width="24" height="22" rx="11" fill="#f2c499" stroke="#d99f72" stroke-width="3" />
      )}
      {/* index */}
      {up.index ? <rect x="34" y="14" width="16" height="58" rx="8" fill="#ffd9b3" stroke="#d99f72" stroke-width="3" /> : null}
      {/* middle */}
      {up.middle ? <rect x="52" y="6" width="16" height="66" rx="8" fill="#ffd9b3" stroke="#d99f72" stroke-width="3" /> : null}
      {/* ring */}
      {up.ring ? <rect x="70" y="16" width="16" height="56" rx="8" fill="#ffd9b3" stroke="#d99f72" stroke-width="3" /> : null}
      {/* pinky */}
      {up.pinky ? <rect x="88" y="30" width="14" height="44" rx="7" fill="#ffd9b3" stroke="#d99f72" stroke-width="3" /> : null}
      {/* palm */}
      <rect x="30" y="62" width="74" height="66" rx="26" fill="#ffd9b3" stroke="#d99f72" stroke-width="3" />
      {/* curled fingers hint */}
      {!up.index ? <circle cx="42" cy="70" r="8" fill="#f2c499" stroke="#d99f72" stroke-width="2.5" /> : null}
      {!up.middle ? <circle cx="60" cy="69" r="8" fill="#f2c499" stroke="#d99f72" stroke-width="2.5" /> : null}
      {!up.ring ? <circle cx="78" cy="70" r="8" fill="#f2c499" stroke="#d99f72" stroke-width="2.5" /> : null}
      {!up.pinky ? <circle cx="94" cy="73" r="7" fill="#f2c499" stroke="#d99f72" stroke-width="2.5" /> : null}
    </svg>
  );
}

export function FingerShow(p: { value: number }) {
  const n = Math.max(0, Math.min(10, p.value));
  const left = Math.min(5, n);
  const right = Math.max(0, n - 5);
  return (
    <div class="nu-flash-hands" aria-label={n + ' vingers'}>
      <HandSvg count={left} />
      {right > 0 ? <HandSvg count={right} flip /> : null}
    </div>
  );
}

/* ======================= Crocodile sign SVG for Compare ======================= */

export function CrocSign(p: { kind: 'gt' | 'lt' | 'eq' }) {
  if (p.kind === 'eq') {
    return (
      <svg viewBox="0 0 80 60" class="nu-croc-svg" aria-hidden="true">
        <rect x="14" y="15" width="52" height="10" rx="5" fill="#7a5cff" />
        <rect x="14" y="35" width="52" height="10" rx="5" fill="#7a5cff" />
      </svg>
    );
  }
  const flip = p.kind === 'gt';
  return (
    <svg
      viewBox="0 0 80 60"
      class="nu-croc-svg"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      {/* crocodile open mouth '<' eats the RIGHT side; flipped '>' eats the LEFT side */}
      <polygon points="10,30 68,6 68,18 32,30 68,42 68,54" fill="#3ed598" stroke="#1fa974" stroke-width="3" stroke-linejoin="round" />
      <polygon points="44,17 48,25 54,15" fill="#ffffff" />
      <polygon points="44,43 48,35 54,45" fill="#ffffff" />
      <circle cx="32" cy="18" r="5" fill="#ffffff" />
      <circle cx="33" cy="18" r="2.5" fill="#3a2a6a" />
    </svg>
  );
}

/* ======================= Generic Euro Coin / Note SVG ======================= */

export function MoneyArt(p: { denom: Denom; small?: boolean }) {
  const d = p.denom;
  if (d === 1) {
    return (
      <svg viewBox="0 0 80 80" class={'nu-money-svg' + (p.small ? ' is-sm' : '')} aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#e5d58b" stroke="#b89835" stroke-width="4" />
        <circle cx="40" cy="40" r="25" fill="#f0f2f7" stroke="#b6becc" stroke-width="2.5" />
        <text x="40" y="49" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="28" fill="#3a2a6a">€1</text>
      </svg>
    );
  }
  if (d === 2) {
    return (
      <svg viewBox="0 0 80 80" class={'nu-money-svg' + (p.small ? ' is-sm' : '')} aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#e9ecf2" stroke="#9ea7b8" stroke-width="4" />
        <circle cx="40" cy="40" r="25" fill="#ffd970" stroke="#c89b24" stroke-width="2.5" />
        <text x="40" y="49" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="28" fill="#3a2a6a">€2</text>
      </svg>
    );
  }
  const bg = d === 5 ? '#c6ecd7' : '#ffc9d4';
  const bd = d === 5 ? '#35a66e' : '#e0568a';
  const fg = d === 5 ? '#1b6d43' : '#9c2554';
  return (
    <svg viewBox="0 0 116 68" class={'nu-money-svg is-note' + (p.small ? ' is-sm' : '')} aria-hidden="true">
      <rect x="3" y="3" width="110" height="62" rx="10" fill={bg} stroke={bd} stroke-width="4" />
      <rect x="10" y="10" width="96" height="48" rx="6" fill="none" stroke={bd} stroke-width="2" stroke-dasharray="6 4" opacity="0.55" />
      <circle cx="28" cy="34" r="14" fill="#ffffff" opacity="0.55" />
      <text x="64" y="44" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="30" fill={fg}>{'€' + d}</text>
    </svg>
  );
}

/* ======================= Analog Castle Clock (read & draggable set) ======================= */

export interface ClockFaceProps {
  hour: number;
  minute: 0 | 30;
  interactive?: boolean;
  allowHalf?: boolean;
  onChange?: (hour: number, minute: 0 | 30) => void;
  clockRef?: (el: SVGSVGElement | null) => void;
}

function pointToClock(svg: SVGSVGElement, clientX: number, clientY: number): { angle: number; dist: number } {
  const r = svg.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy) / (r.width / 2);
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return { angle: deg, dist };
}

export function CastleClock(p: ClockFaceProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef<{ mode: 'hour' | 'min'; pointerId: number } | null>(null);
  const onChangeRef = useRef(p.onChange);
  onChangeRef.current = p.onChange;
  const stateRef = useRef({ hour: normHour(p.hour), minute: p.minute, allowHalf: !!p.allowHalf });
  stateRef.current = { hour: normHour(p.hour), minute: p.minute, allowHalf: !!p.allowHalf };

  useEffect(() => {
    const move = (ev: PointerEvent): void => {
      const dr = dragging.current;
      const svg = svgRef.current;
      if (!dr || dr.pointerId !== ev.pointerId || !svg || !onChangeRef.current) return;
      const { angle } = pointToClock(svg, ev.clientX, ev.clientY);
      const cur = stateRef.current;
      if (dr.mode === 'min') {
        const nextMin: 0 | 30 = cur.allowHalf && angle >= 90 && angle < 270 ? 30 : 0;
        if (nextMin !== cur.minute) onChangeRef.current(cur.hour, nextMin);
      } else {
        // Subtract half-hour offset when minute === 30 so dragging hour hand feels exact!
        const adj = cur.minute === 30 ? (angle - 15 + 360) % 360 : angle;
        const h = normHour(Math.round(adj / 30));
        if (h !== cur.hour) onChangeRef.current(h, cur.minute);
      }
    };
    const up = (ev: PointerEvent): void => {
      if (dragging.current && dragging.current.pointerId === ev.pointerId) dragging.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

  const h = normHour(p.hour);
  const minAngle = p.minute === 30 ? 180 : 0;
  const hourAngle = (h % 12) * 30 + (p.minute === 30 ? 15 : 0);

  const startDrag = (kind: 'hour' | 'min') => (ev: PointerEvent): void => {
    if (!p.interactive) return;
    ev.stopPropagation();
    ev.preventDefault();
    if (dragging.current) return;
    dragging.current = { mode: kind, pointerId: ev.pointerId };
    try { (ev.currentTarget as Element).setPointerCapture(ev.pointerId); } catch { /* synthetic */ }
  };

  const tapFace = (ev: PointerEvent): void => {
    if (!p.interactive || dragging.current || !svgRef.current || !p.onChange) return;
    const { angle, dist } = pointToClock(svgRef.current, ev.clientX, ev.clientY);
    if (dist < 0.25) return;
    // Direct tap near bottom (6) toggles half hour when allowHalf and tapping outer ring
    const nearestHour = normHour(Math.round(angle / 30));
    p.onChange(nearestHour, p.minute);
  };

  const nums = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  return (
    <svg
      ref={(el) => {
        svgRef.current = el;
        if (p.clockRef) p.clockRef(el);
      }}
      viewBox="0 0 220 220"
      class={'nu-clock-svg' + (p.interactive ? ' is-interactive' : '')}
      data-hour={h}
      data-minute={p.minute}
      onPointerDown={tapFace}
      aria-label={'Klok op ' + h + ':' + (p.minute === 30 ? '30' : '00')}
    >
      {/* decorative castle crown rim */}
      <circle cx="110" cy="110" r="102" fill="#ffd23f" stroke="#e0a800" stroke-width="5" />
      <circle cx="110" cy="110" r="90" fill="#fffdf8" stroke="#cfc3f3" stroke-width="4" />
      {/* minute ticks */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        const x1 = 110 + Math.sin(a) * 80;
        const y1 = 110 - Math.cos(a) * 80;
        const x2 = 110 + Math.sin(a) * 86;
        const y2 = 110 - Math.cos(a) * 86;
        return <line key={'t' + i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#9c89d6" stroke-width={i % 3 === 0 ? '4' : '2.5'} stroke-linecap="round" />;
      })}
      {/* numerals */}
      {nums.map((num, idx) => {
        const a = (idx * 30 * Math.PI) / 180;
        const x = 110 + Math.sin(a) * 66;
        const y = 110 - Math.cos(a) * 66 + 6;
        return (
          <text
            key={num}
            x={x}
            y={y}
            text-anchor="middle"
            font-family="Fredoka, Nunito, sans-serif"
            font-weight="700"
            font-size="18"
            fill="#3a2a6a"
          >
            {num}
          </text>
        );
      })}
      {/* hour hand (short, thick purple) */}
      <g transform={'rotate(' + hourAngle + ' 110 110)'} class={p.interactive ? 'nu-clock-hand' : undefined} data-hand="hour" onPointerDown={startDrag('hour')}>
        <line x1="110" y1="116" x2="110" y2="62" stroke="#5238d6" stroke-width="11" stroke-linecap="round" />
        {p.interactive ? <circle cx="110" cy="60" r="14" fill="#7a5cff" opacity="0.35" /> : null}
        {p.interactive ? <circle cx="110" cy="60" r="7" fill="#ffd23f" stroke="#5238d6" stroke-width="2" /> : null}
      </g>
      {/* minute hand (long, coral/pink) */}
      <g transform={'rotate(' + minAngle + ' 110 110)'} class={p.interactive ? 'nu-clock-hand' : undefined} data-hand="minute" onPointerDown={startDrag('min')}>
        <line x1="110" y1="118" x2="110" y2="38" stroke="#ff6fa8" stroke-width="7" stroke-linecap="round" />
        {p.interactive ? <circle cx="110" cy="38" r="13" fill="#ff6fa8" opacity="0.35" /> : null}
        {p.interactive ? <circle cx="110" cy="38" r="6" fill="#ffffff" stroke="#d94a85" stroke-width="2" /> : null}
      </g>
      {/* center jewel */}
      <circle cx="110" cy="110" r="9" fill="#ffd23f" stroke="#5238d6" stroke-width="3" />
    </svg>
  );
}
