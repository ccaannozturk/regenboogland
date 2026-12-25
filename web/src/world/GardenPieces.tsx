import { RAINBOW_COLOURS } from '@/core/catalog';
import { UnicornArt } from './UnicornArt';

const flower = (c: string) => (
  <g><rect x="48" y="52" width="4" height="40" rx="2" fill="#2f9d5c" /><path d="M50 78 Q34 70 30 58 Q46 60 50 74Z" fill="#3fb76e" />
    {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={50 + Math.cos((a * Math.PI) / 180) * 13} cy={40 + Math.sin((a * Math.PI) / 180) * 13} r="11" fill={c} />)}<circle cx="50" cy="40" r="9" fill="#fff4b0" /></g>
);
const tree = (apples: boolean) => (
  <g><rect x="44" y="56" width="12" height="38" rx="5" fill="#a8693a" /><circle cx="50" cy="34" r="28" fill="#3fb76e" /><circle cx="30" cy="48" r="17" fill="#52c97a" /><circle cx="70" cy="48" r="17" fill="#52c97a" /><circle cx="42" cy="24" r="7" fill="#fff" opacity="0.2" />
    {apples ? [[36, 38], [62, 30], [54, 52], [72, 50], [30, 52]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#ff4d4d" />) : null}</g>
);

export function GardenPiece(p: { id: string }) {
  const id = p.id;
  if (id.indexOf('uni:') === 0) return <UnicornArt id={id.slice(4)} class="rb-gp-uni" />;
  const art = (() => {
    switch (id) {
      case 'flower.red': return flower('#ff5d6c');
      case 'flower.yellow': return flower('#ffd23f');
      case 'flower.blue': return flower('#5cb8ff');
      case 'flower.pink': return flower('#ff8fc4');
      case 'tree.round': return tree(false);
      case 'tree.apple': return tree(true);
      case 'mushroom': return <g><rect x="42" y="56" width="16" height="32" rx="7" fill="#fff4de" stroke="#e5d3b0" stroke-width="2" /><path d="M14 60 Q14 20 50 20 Q86 20 86 60Z" fill="#ff5d6c" /><circle cx="34" cy="42" r="6" fill="#fff" /><circle cx="58" cy="34" r="7" fill="#fff" /><circle cx="72" cy="50" r="5" fill="#fff" /></g>;
      case 'rainbow': return <g fill="none" stroke-width="7">{RAINBOW_COLOURS.map((c, i) => <path key={c} d={`M${8 + i * 6} 80 A${42 - i * 6} ${42 - i * 6} 0 0 1 ${92 - i * 6} 80`} stroke={c} />)}</g>;
      case 'cloud': return <g fill="#fff" stroke="#d5e6f5" stroke-width="2"><ellipse cx="50" cy="62" rx="40" ry="18" /><circle cx="32" cy="50" r="18" /><circle cx="58" cy="42" r="22" /><circle cx="76" cy="56" r="14" /></g>;
      case 'sun': return <g><circle cx="50" cy="50" r="22" fill="#ffd23f" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x="47" y="6" width="6" height="14" rx="3" fill="#ffb02e" transform={`rotate(${a} 50 50)`} />)}<circle cx="43" cy="46" r="2.4" fill="#3a2a6a" /><circle cx="57" cy="46" r="2.4" fill="#3a2a6a" /><path d="M42 56 Q50 63 58 56" fill="none" stroke="#c4326d" stroke-width="2.6" stroke-linecap="round" /></g>;
      case 'butterfly': return <g><ellipse cx="34" cy="42" rx="22" ry="26" fill="#ff8fc4" transform="rotate(-20 34 42)" /><ellipse cx="66" cy="42" rx="22" ry="26" fill="#b69bff" transform="rotate(20 66 42)" /><ellipse cx="36" cy="66" rx="14" ry="16" fill="#ffd23f" /><ellipse cx="64" cy="66" rx="14" ry="16" fill="#7fd3ff" /><rect x="47" y="30" width="6" height="46" rx="3" fill="#3a2a6a" /></g>;
      case 'fence': return <g fill="#fffdf8" stroke="#e0d6c0" stroke-width="2">{[8, 30, 52, 74].map((x) => <path key={x} d={`M${x} 90 V46 L${x + 9} 36 L${x + 18} 46 V90Z`} />)}<rect x="4" y="56" width="92" height="9" rx="3" /><rect x="4" y="74" width="92" height="9" rx="3" /></g>;
      case 'pond': return <g><ellipse cx="50" cy="64" rx="46" ry="26" fill="#7fd3ff" stroke="#3fa4e0" stroke-width="4" /><ellipse cx="38" cy="58" rx="14" ry="5" fill="#fff" opacity="0.45" /><ellipse cx="68" cy="70" rx="9" ry="5" fill="#3fb76e" /></g>;
      case 'bush': return <g fill="#3fb76e"><circle cx="30" cy="62" r="20" /><circle cx="56" cy="54" r="26" fill="#52c97a" /><circle cx="76" cy="68" r="17" /><circle cx="52" cy="50" r="5" fill="#ff8fc4" /><circle cx="36" cy="58" r="4" fill="#ff8fc4" /><circle cx="70" cy="62" r="4" fill="#ff8fc4" /></g>;
      case 'star': return <path d="M50 8 L61 36 L92 38 L68 58 L76 88 L50 72 L24 88 L32 58 L8 38 L39 36Z" fill="#ffd23f" stroke="#e0a800" stroke-width="4" stroke-linejoin="round" />;
      case 'house': return <g><rect x="16" y="46" width="68" height="46" fill="#fff0f6" stroke="#e0568a" stroke-width="3" /><path d="M8 48 L50 12 L92 48Z" fill="#ff6fa8" stroke="#e0568a" stroke-width="3" stroke-linejoin="round" /><rect x="42" y="64" width="16" height="28" rx="8" fill="#7a5cff" /><rect x="22" y="56" width="14" height="14" fill="#9be7ff" stroke="#e0568a" stroke-width="2" /><rect x="64" y="56" width="14" height="14" fill="#9be7ff" stroke="#e0568a" stroke-width="2" /></g>;
      case 'bee': return <g><ellipse cx="50" cy="56" rx="26" ry="20" fill="#ffd23f" /><path d="M40 38 V74 M54 36 V76 M66 42 V70" stroke="#3a2a6a" stroke-width="6" /><ellipse cx="42" cy="36" rx="12" ry="9" fill="#d9f1ff" stroke="#9fd0ef" stroke-width="2" transform="rotate(-20 42 36)" /><ellipse cx="62" cy="34" rx="12" ry="9" fill="#d9f1ff" stroke="#9fd0ef" stroke-width="2" transform="rotate(20 62 34)" /><circle cx="70" cy="52" r="3" fill="#3a2a6a" /></g>;
      case 'bench': return <g><rect x="10" y="40" width="80" height="12" rx="4" fill="#c98d4a" /><rect x="10" y="22" width="80" height="12" rx="4" fill="#d9a05c" /><rect x="16" y="52" width="9" height="34" rx="3" fill="#a8693a" /><rect x="75" y="52" width="9" height="34" rx="3" fill="#a8693a" /></g>;
      default: return <circle cx="50" cy="50" r="30" fill="#e5dcff" />;
    }
  })();
  return <svg viewBox="0 0 100 100" class="rb-gp" aria-hidden="true">{art}</svg>;
}
