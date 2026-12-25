import type { ComponentChildren, JSX } from 'preact';

/**
 * Illustrated backdrops for the picture books. Each scene is a layered SVG (sky, far, middle, near) in a 400 x 470 box.
 * Only transform and opacity are animated (drifting clouds, twinkling stars, waves, snow). Pictures are placed on top by the page.
 */
const W = 400, H = 470;

function Defs(p: { id: string; top: string; bottom: string }) {
  return <defs><linearGradient id={'sky-' + p.id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={p.top} /><stop offset="1" stop-color={p.bottom} /></linearGradient></defs>;
}
function Sky(p: { id: string; top: string; bottom: string; h?: number }) {
  return <g><Defs id={p.id} top={p.top} bottom={p.bottom} /><rect width={W} height={p.h || H} fill={'url(#sky-' + p.id + ')'} /></g>;
}
function Cloud(p: { x: number; y: number; s?: number; d?: number; o?: number }) {
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + (p.s || 1) + ')'} opacity={p.o ?? 0.95}>
      <g class={'rd-drift d' + (p.d || 0)}>
        <ellipse cx="0" cy="4" rx="44" ry="14" fill="#fff" /><circle cx="-16" cy="-6" r="16" fill="#fff" /><circle cx="8" cy="-12" r="21" fill="#fff" /><circle cx="30" cy="-2" r="13" fill="#fff" />
      </g>
    </g>
  );
}
function Sun(p: { x: number; y: number; r?: number }) {
  const r = p.r || 26;
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ')'}>
      <g class="rd-pulse"><circle r={r * 1.9} fill="#fff6b0" opacity=".35" /><circle r={r * 1.4} fill="#ffec7a" opacity=".5" /></g>
      <circle r={r} fill="#ffd23f" /><circle r={r * 0.78} fill="#ffe27a" />
    </g>
  );
}
function Moon(p: { x: number; y: number; r?: number }) {
  const r = p.r || 30;
  return <g transform={'translate(' + p.x + ' ' + p.y + ')'}><circle r={r * 1.7} fill="#fff7d0" opacity=".12" /><circle r={r * 1.3} fill="#fff7d0" opacity=".2" /><circle r={r} fill="#fff3bf" /><circle cx={r * 0.35} cy={-r * 0.1} r={r * 0.82} fill="#16204a" opacity=".0" /><circle cx={-r * 0.3} cy={r * 0.2} r={r * 0.18} fill="#f0e2a0" /><circle cx={r * 0.25} cy={-r * 0.3} r={r * 0.12} fill="#f0e2a0" /></g>;
}
function Hill(p: { d: string; fill: string; o?: number }) { return <path d={p.d} fill={p.fill} opacity={p.o ?? 1} />; }
function Tree(p: { x: number; y: number; s?: number; a?: string; b?: string; trunk?: string }) {
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + (p.s || 1) + ')'}>
      <rect x="-6" y="-38" width="12" height="38" rx="4" fill={p.trunk || '#9a6b3e'} />
      <circle cx="0" cy="-58" r="28" fill={p.a || '#5cbf6a'} /><circle cx="-19" cy="-44" r="19" fill={p.b || '#7ad084'} /><circle cx="20" cy="-46" r="20" fill={p.a || '#5cbf6a'} /><circle cx="2" cy="-78" r="16" fill={p.b || '#7ad084'} />
    </g>
  );
}
function Pine(p: { x: number; y: number; s?: number; a?: string; b?: string; snow?: boolean }) {
  const a = p.a || '#2f8f5b', b = p.b || '#3aa56b';
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + (p.s || 1) + ')'}>
      <rect x="-5" y="-14" width="10" height="16" fill="#8a5a33" />
      <path d="M-34 -10L0 -62L34 -10Z" fill={a} /><path d="M-28 -40L0 -88L28 -40Z" fill={b} /><path d="M-20 -68L0 -112L20 -68Z" fill={a} />
      {p.snow ? <g fill="#fff"><path d="M-14 -28L0 -62L14 -28Q0 -34 -14 -28Z" /><path d="M-10 -58L0 -88L10 -58Q0 -64 -10 -58Z" /><path d="M-7 -86L0 -112L7 -86Q0 -91 -7 -86Z" /></g> : null}
    </g>
  );
}
function Bush(p: { x: number; y: number; s?: number; c?: string; d?: string }) {
  return <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + (p.s || 1) + ')'}><ellipse cx="0" cy="-12" rx="30" ry="16" fill={p.c || '#4fae6a'} /><circle cx="-16" cy="-18" r="14" fill={p.d || '#63c27c'} /><circle cx="14" cy="-20" r="16" fill={p.c || '#4fae6a'} /></g>;
}
function Flower(p: { x: number; y: number; c?: string; s?: number }) {
  const c = p.c || '#ff6fa8';
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + (p.s || 1) + ')'}>
      <path d="M0 0V-16" stroke="#3aa56b" stroke-width="2.5" stroke-linecap="round" />
      <circle cx="-4.5" cy="-19" r="4.5" fill={c} /><circle cx="4.5" cy="-19" r="4.5" fill={c} /><circle cx="0" cy="-24" r="4.5" fill={c} /><circle cx="0" cy="-15" r="4.5" fill={c} /><circle cx="0" cy="-19.5" r="3.2" fill="#ffd23f" />
    </g>
  );
}
function Flowers(p: { xs: number[]; y: number; cs?: string[] }) {
  const cs = p.cs || ['#ff6fa8', '#ffd23f', '#fff', '#ff9a3c', '#b79bff'];
  return <g>{p.xs.map((x, i) => <Flower key={i} x={x} y={p.y + ((i * 7) % 12)} c={cs[i % cs.length]} s={0.9 + (i % 3) * 0.15} />)}</g>;
}
function Stars(p: { pts: number[][] }) {
  return <g fill="#fffbe0">{p.pts.map((s, i) => <circle key={i} cx={s[0]} cy={s[1]} r={s[2]} class={'rd-twinkle t' + (i % 3)} />)}</g>;
}
function Fence(p: { y: number; color?: string; x0?: number; x1?: number }) {
  const out = [];
  for (let x = p.x0 ?? 10; x < (p.x1 ?? 400); x += 34) out.push(<rect key={x} x={x} y={p.y - 36} width="14" height="38" rx="4" fill={p.color || '#fff'} />);
  return <g>{out}<rect x={p.x0 ?? 0} y={p.y - 26} width={(p.x1 ?? 400) - (p.x0 ?? 0)} height="7" fill={p.color || '#fff'} /><rect x={p.x0 ?? 0} y={p.y - 12} width={(p.x1 ?? 400) - (p.x0 ?? 0)} height="7" fill={p.color || '#fff'} /></g>;
}
function Window(p: { x: number; y: number; w?: number; h?: number; day?: boolean }) {
  const w = p.w || 56, h = p.h || 64;
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ')'}>
      <rect width={w} height={h} rx="6" fill="#fff" /><rect x="5" y="5" width={w - 10} height={h - 10} rx="3" fill={p.day === false ? '#1d2a5c' : '#bfe8ff'} />
      <path d={'M' + w / 2 + ' 5V' + (h - 5) + 'M5 ' + h / 2 + 'H' + (w - 5)} stroke="#fff" stroke-width="4" />
      {p.day === false ? <circle cx={w * 0.7} cy={h * 0.3} r="6" fill="#fff3bf" /> : <path d={'M10 ' + (h - 12) + 'Q' + w / 2 + ' ' + (h - 30) + ' ' + (w - 10) + ' ' + (h - 12) + 'V' + (h - 5) + 'H10Z'} fill="#9fe0a0" />}
    </g>
  );
}
function House(p: { x: number; y: number; s?: number; wall?: string; roof?: string }) {
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + (p.s || 1) + ')'}>
      <rect x="-60" y="-100" width="120" height="100" fill={p.wall || '#ffe3c2'} />
      <path d="M-74 -98L0 -158L74 -98Z" fill={p.roof || '#e9573f'} /><rect x="30" y="-150" width="16" height="34" fill="#b9472f" />
      <rect x="-14" y="-56" width="30" height="56" rx="4" fill="#8a5a33" /><circle cx="9" cy="-28" r="2.6" fill="#ffd23f" />
      <rect x="-50" y="-82" width="28" height="28" rx="3" fill="#bfe8ff" stroke="#fff" stroke-width="4" /><rect x="26" y="-82" width="28" height="28" rx="3" fill="#bfe8ff" stroke="#fff" stroke-width="4" />
    </g>
  );
}

function Svg(p: { children: ComponentChildren }) {
  return <svg class="rd-scene-svg" viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="xMidYMid slice" aria-hidden="true">{p.children}</svg>;
}

/* ---------------------------------------------------------------- the scenes */
function Bos() {
  return (
    <Svg>
      <Sky id="bos" top="#b9e6d0" bottom="#f1fbdc" />
      <Sun x={310} y={70} r={20} />
      <Hill d="M0 250Q80 190 170 240T330 215T400 235V470H0Z" fill="#a9dcb5" o={0.8} />
      <g><Pine x={40} y={300} s={0.8} a="#3d9a68" b="#4db07a" /><Pine x={96} y={310} s={0.7} a="#3d9a68" b="#4db07a" /><Pine x={330} y={300} s={0.85} a="#3d9a68" b="#4db07a" /><Pine x={375} y={312} s={0.65} a="#3d9a68" b="#4db07a" /></g>
      <Hill d="M0 300Q110 262 220 296T400 285V470H0Z" fill="#6cc084" />
      <Pine x={70} y={335} s={1.15} /><Pine x={150} y={345} s={0.9} /><Pine x={300} y={338} s={1.05} /><Pine x={360} y={350} s={1.3} />
      <path d="M200 52L150 330H250Z" fill="#fffbd0" opacity=".16" /><path d="M262 40L225 330H300Z" fill="#fffbd0" opacity=".12" />
      <Hill d="M0 340Q120 318 230 342T400 336V470H0Z" fill="#3f9e5d" />
      <Hill d="M0 390Q100 372 210 392T400 384V470H0Z" fill="#2f8a4f" />
      <g transform="translate(40 392)"><path d="M-10 0Q0-22 10 0Z" fill="#e9573f" /><circle cx="-2" cy="-8" r="2" fill="#fff" /><rect x="-2.5" y="0" width="5" height="9" fill="#fff4dc" /></g>
      <g transform="translate(350 410) scale(1.2)"><path d="M-10 0Q0-22 10 0Z" fill="#e9573f" /><circle cx="3" cy="-8" r="2" fill="#fff" /><rect x="-2.5" y="0" width="5" height="9" fill="#fff4dc" /></g>
      <path d="M-10 470L-4 400L12 398L24 470Z" fill="#7a5230" /><path d="M392 470L388 392L408 396L412 470Z" fill="#7a5230" />
      <Flowers xs={[100, 180, 260, 320]} y={430} cs={['#fff', '#ffd23f', '#ff9ec7']} />
    </Svg>
  );
}
function Zee() {
  const waves = [];
  for (let i = 0; i < 6; i++) waves.push(<path key={i} d={'M-40 ' + (186 + i * 44) + 'q20 -12 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0'} fill="none" stroke="#fff" stroke-width="3" opacity={0.35 - i * 0.04} class={'rd-wave w' + (i % 2)} />);
  return (
    <Svg>
      <Sky id="zee1" top="#9ddcff" bottom="#e8f8ff" h={190} />
      <defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fb6f0" /><stop offset=".5" stop-color="#1f8fd8" /><stop offset="1" stop-color="#16539b" /></linearGradient></defs>
      <Sun x={72} y={64} r={22} /><Cloud x={250} y={60} s={1.1} d={1} /><Cloud x={350} y={112} s={0.7} d={2} />
      <rect y="170" width={W} height="300" fill="url(#sea)" />
      <path d="M0 176Q50 164 100 176T200 176T300 176T400 176V196H0Z" fill="#6fcbf6" />
      <g>{waves}</g>
      <path d="M0 330L60 250L110 330ZM260 330L330 232L400 330Z" fill="#0e3f80" opacity=".18" />
      <g fill="none" stroke="#fff" stroke-width="2.5" opacity=".55"><circle cx="60" cy="340" r="6" class="rd-bubble b0" /><circle cx="90" cy="380" r="4" class="rd-bubble b1" /><circle cx="330" cy="350" r="7" class="rd-bubble b2" /><circle cx="350" cy="410" r="4" class="rd-bubble b0" /></g>
      <path d="M0 470V418Q30 440 60 412Q90 438 130 414Q160 440 200 420Q240 444 280 414Q330 440 360 416Q385 430 400 420V470Z" fill="#e8c98a" />
      <g stroke="#2fa86a" stroke-width="7" fill="none" stroke-linecap="round"><path d="M30 440Q20 410 34 388" /><path d="M46 440Q58 412 44 392" /><path d="M360 444Q370 410 356 384" /></g>
    </Svg>
  );
}
function Strand() {
  return (
    <Svg>
      <Sky id="strand" top="#8fd6ff" bottom="#e9f8ff" h={200} />
      <defs><linearGradient id="sea2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#58c7f0" /><stop offset="1" stop-color="#2d9fe0" /></linearGradient></defs>
      <Sun x={310} y={62} r={24} /><Cloud x={90} y={70} d={1} /><Cloud x={220} y={120} s={0.7} d={2} />
      <rect y="150" width={W} height="82" fill="url(#sea2)" />
      <g fill="none" stroke="#fff" stroke-width="3" opacity=".6"><path d="M-30 170q20 -8 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0" class="rd-wave w0" /><path d="M-30 196q20 -8 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0" class="rd-wave w1" /></g>
      <path d="M0 232Q70 214 140 228T280 224T400 230V470H0Z" fill="#fff" opacity=".9" />
      <path d="M0 240Q80 224 160 238T320 234T400 242V470H0Z" fill="#f6dc9c" />
      <path d="M0 330Q120 304 230 332T400 318V470H0Z" fill="#efcf86" />
      <g fill="#fff" opacity=".7"><circle cx="70" cy="300" r="4" /><circle cx="300" cy="360" r="5" /><circle cx="150" cy="410" r="4" /></g>
      <g transform="translate(330 290)"><path d="M0 0V-90" stroke="#8a5a33" stroke-width="5" /><path d="M-52 -80Q0 -128 52 -80Z" fill="#ff6fa8" /><path d="M-52 -80Q-26 -96 0 -80Q26 -96 52 -80Q26 -72 0 -80Q-26 -72 -52 -80Z" fill="#fff" opacity=".5" /></g>
      <g transform="translate(60 404)"><path d="M0 0Q-18 -2 -14 -16Q0 -32 14 -16Q18 -2 0 0Z" fill="#ffb4cf" /><path d="M0 -2V-24M-6 -4L-9 -20M6 -4L9 -20" stroke="#ff7fae" stroke-width="2" /></g>
    </Svg>
  );
}
function Huis() {
  return (
    <Svg>
      <Sky id="huis" top="#a6defc" bottom="#f1fbff" />
      <Sun x={64} y={70} r={20} /><Cloud x={290} y={64} d={1} /><Cloud x={170} y={120} s={0.6} d={2} />
      <Hill d="M0 250Q100 210 200 244T400 232V470H0Z" fill="#c5eaa6" />
      <House x={200} y={330} s={1.65} />
      <Hill d="M0 330Q120 310 230 332T400 324V470H0Z" fill="#8fd47f" />
      <path d="M170 336L130 470H270L230 336Z" fill="#f2dcae" />
      <Fence y={350} x0={0} x1={110} /><Fence y={350} x0={292} x1={400} />
      <Bush x={70} y={392} s={1.2} /><Bush x={330} y={396} s={1.3} /><Tree x={366} y={338} s={0.9} />
      <Hill d="M0 410Q100 396 200 412T400 404V470H0Z" fill="#6cc277" />
      <Flowers xs={[20, 60, 110, 290, 330, 380]} y={440} />
    </Svg>
  );
}
function Tuin() {
  return (
    <Svg>
      <Sky id="tuin" top="#9fdcff" bottom="#f0fbff" />
      <Sun x={332} y={60} r={22} /><Cloud x={80} y={64} d={1} /><Cloud x={220} y={108} s={0.7} d={2} />
      <Hill d="M0 220Q90 180 190 214T400 200V470H0Z" fill="#b4e59b" />
      <Tree x={60} y={282} s={1.3} /><Tree x={352} y={290} s={1.1} a="#ff9ec7" b="#ffc2dc" />
      <Hill d="M0 280Q110 258 210 282T400 270V470H0Z" fill="#86d67a" />
      <Fence y={310} color="#fff" />
      <Hill d="M0 330Q120 312 220 334T400 326V470H0Z" fill="#6dc872" />
      <g transform="translate(0 0)"><rect x="40" y="342" width="130" height="36" rx="14" fill="#9a6b3e" opacity=".85" /><rect x="230" y="346" width="130" height="34" rx="14" fill="#9a6b3e" opacity=".85" /></g>
      <Flowers xs={[54, 80, 106, 132, 156, 246, 272, 298, 324, 346]} y={366} cs={['#ff6fa8', '#ffd23f', '#fff', '#b79bff']} />
      <Hill d="M0 410Q100 392 200 412T400 404V470H0Z" fill="#54b862" />
      <Flowers xs={[30, 120, 200, 290, 380]} y={448} />
    </Svg>
  );
}
function Wei() {
  return (
    <Svg>
      <Sky id="wei" top="#8fd3ff" bottom="#eefaff" />
      <Sun x={70} y={66} r={22} /><Cloud x={260} y={62} s={1.2} d={1} /><Cloud x={150} y={128} s={0.7} d={2} /><Cloud x={360} y={140} s={0.6} d={0} />
      <Hill d="M0 230Q80 180 180 226T400 206V470H0Z" fill="#bfe9a2" />
      <Hill d="M0 290Q130 250 250 292T400 278V470H0Z" fill="#9edc84" />
      <Tree x={330} y={292} s={1} /><Bush x={60} y={300} s={1.2} />
      <Fence y={332} color="#d9a066" x0={0} x1={400} />
      <Hill d="M0 340Q120 322 230 344T400 334V470H0Z" fill="#7bcf72" />
      <Hill d="M0 410Q100 392 210 414T400 404V470H0Z" fill="#62bb62" />
      <Flowers xs={[40, 110, 170, 250, 330, 380]} y={430} cs={['#fff', '#ffd23f', '#ff9ec7']} />
    </Svg>
  );
}
function Kamer() {
  const stripes = [];
  for (let x = 0; x < W; x += 40) stripes.push(<rect key={x} x={x} y="0" width="20" height="330" fill="#fff" opacity=".35" />);
  return (
    <Svg>
      <rect width={W} height="330" fill="#ffd6e7" /><g>{stripes}</g>
      <rect y="316" width={W} height="14" fill="#fff" /><rect y="330" width={W} height="140" fill="#d9a066" />
      <g stroke="#bd8447" stroke-width="3"><path d="M0 360H400M0 396H400M0 434H400M90 330V360M250 360V396M150 396V434M320 434V470" /></g>
      <Window x={56} y={80} w={96} h={118} />
      <path d="M44 76Q74 96 70 190L44 190Z" fill="#ff6fa8" opacity=".9" /><path d="M164 76Q134 96 138 190L164 190Z" fill="#ff6fa8" opacity=".9" />
      <rect x="44" y="70" width="132" height="8" rx="4" fill="#d94a85" />
      <rect x="230" y="96" width="120" height="8" rx="3" fill="#b8793e" /><rect x="236" y="62" width="14" height="34" fill="#7a5cff" /><rect x="252" y="54" width="14" height="42" fill="#ff9a3c" /><rect x="268" y="66" width="12" height="30" fill="#3ed598" /><rect x="282" y="58" width="16" height="38" fill="#35b8ff" />
      <rect x="230" y="168" width="120" height="8" rx="3" fill="#b8793e" /><rect x="244" y="146" width="22" height="22" rx="4" fill="#ffd23f" /><circle cx="316" cy="156" r="12" fill="#fff" stroke="#b8793e" stroke-width="4" />
      <ellipse cx="200" cy="420" rx="150" ry="30" fill="#b79bff" opacity=".85" /><ellipse cx="200" cy="420" rx="110" ry="20" fill="#d6c7ff" />
      <path d="M340 330V250" stroke="#8a5a33" stroke-width="5" /><path d="M318 252L330 214H350L362 252Z" fill="#ffe27a" /><ellipse cx="340" cy="332" rx="20" ry="6" fill="#8a5a33" />
    </Svg>
  );
}
function Keuken() {
  const tiles = [];
  for (let y = 0; y < 220; y += 40) for (let x = (y / 40) % 2 ? -20 : 0; x < W; x += 40) tiles.push(<rect key={x + '-' + y} x={x + 2} y={y + 2} width="36" height="36" rx="4" fill="#fff" opacity=".7" />);
  const floor = [];
  for (let y = 340; y < H; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < W; x += 64) floor.push(<rect key={x + '-' + y} x={x} y={y} width="32" height="32" fill="#f1d9b0" />);
  return (
    <Svg>
      <rect width={W} height="340" fill="#bfe8ff" /><g>{tiles}</g>
      <rect y="340" width={W} height="130" fill="#e6c590" /><g>{floor}</g>
      <rect y="262" width={W} height="14" fill="#fff" />
      <rect x="0" y="276" width={W} height="68" fill="#ff9a3c" /><g stroke="#d9741a" stroke-width="3"><path d="M100 276V344M200 276V344M300 276V344" /></g><g fill="#ffd23f"><circle cx="90" cy="310" r="4" /><circle cx="110" cy="310" r="4" /><circle cx="190" cy="310" r="4" /><circle cx="210" cy="310" r="4" /><circle cx="290" cy="310" r="4" /><circle cx="310" cy="310" r="4" /></g>
      <rect x="22" y="30" width="150" height="90" rx="8" fill="#ff9a3c" /><rect x="28" y="36" width="138" height="78" rx="5" fill="#ffb96b" /><path d="M97 36V114" stroke="#d9741a" stroke-width="3" /><circle cx="90" cy="76" r="4" fill="#ffd23f" /><circle cx="104" cy="76" r="4" fill="#ffd23f" />
      <Window x={238} y={40} w={112} h={92} />
      <g transform="translate(70 186)"><path d="M0 0V-36" stroke="#8a5a33" stroke-width="3" /><circle cy="12" r="18" fill="#8d8aa8" /><circle cy="12" r="12" fill="#a9a6c4" /></g>
      <g transform="translate(130 196)"><path d="M0 0V-46" stroke="#8a5a33" stroke-width="3" /><path d="M-20 0H20L14 24H-14Z" fill="#c8c5de" /></g>
    </Svg>
  );
}
function School() {
  return (
    <Svg>
      <rect width={W} height="340" fill="#fff0c2" /><rect y="330" width={W} height="140" fill="#c9a06b" />
      <g stroke="#b98a55" stroke-width="3"><path d="M0 366H400M0 410H400M0 452H400" /></g>
      <rect x="40" y="48" width="320" height="170" rx="10" fill="#8a5a33" /><rect x="52" y="60" width="296" height="146" rx="6" fill="#2f7a5c" />
      <g stroke="#e8fff4" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"><path d="M80 100H110M80 100V132M110 100V132M80 116H110" /><path d="M140 100Q160 98 160 114T140 130Q160 132 160 146" /><path d="M196 100L216 132L236 100" /><path d="M262 140Q290 90 318 140" opacity=".7" /></g>
      <rect x="52" y="206" width="296" height="10" fill="#d9a066" /><rect x="96" y="202" width="40" height="7" rx="3" fill="#fff" /><rect x="200" y="202" width="22" height="7" rx="3" fill="#ff6fa8" />
      <g transform="translate(330 62)"><circle r="26" fill="#fff" stroke="#35b8ff" stroke-width="5" /><path d="M0 0V-16M0 0L11 6" stroke="#3a2a6a" stroke-width="3.5" stroke-linecap="round" /></g>
      <g><rect x="22" y="262" width="76" height="8" rx="3" fill="#d9a066" /><rect x="30" y="270" width="6" height="52" fill="#a8743b" /><rect x="84" y="270" width="6" height="52" fill="#a8743b" /><rect x="302" y="262" width="76" height="8" rx="3" fill="#d9a066" /><rect x="310" y="270" width="6" height="52" fill="#a8743b" /><rect x="364" y="270" width="6" height="52" fill="#a8743b" /></g>
      <rect x="30" y="246" width="32" height="14" rx="3" fill="#ff6fa8" /><rect x="320" y="244" width="34" height="16" rx="3" fill="#35b8ff" />
    </Svg>
  );
}
function Straat() {
  const dashes = [];
  for (let x = 6; x < W; x += 70) dashes.push(<rect key={x} x={x} y="428" width="40" height="8" rx="3" fill="#fff" />);
  return (
    <Svg>
      <Sky id="straat" top="#9fd9ff" bottom="#f5fbff" />
      <Sun x={340} y={56} r={20} /><Cloud x={110} y={62} d={1} /><Cloud x={250} y={110} s={0.7} d={2} />
      <rect x="10" y="160" width="86" height="190" rx="6" fill="#ff9a8c" /><rect x="100" y="120" width="78" height="230" rx="6" fill="#ffd96b" /><rect x="182" y="176" width="70" height="174" rx="6" fill="#8fd4a6" /><rect x="256" y="140" width="84" height="210" rx="6" fill="#9ec5ff" /><rect x="344" y="188" width="60" height="162" rx="6" fill="#d7b4ff" />
      <g fill="#fff" opacity=".9"><rect x="24" y="180" width="22" height="26" rx="3" /><rect x="58" y="180" width="22" height="26" rx="3" /><rect x="24" y="226" width="22" height="26" rx="3" /><rect x="58" y="226" width="22" height="26" rx="3" /><rect x="114" y="142" width="20" height="26" rx="3" /><rect x="144" y="142" width="20" height="26" rx="3" /><rect x="114" y="188" width="20" height="26" rx="3" /><rect x="144" y="188" width="20" height="26" rx="3" /><rect x="196" y="196" width="18" height="24" rx="3" /><rect x="222" y="196" width="18" height="24" rx="3" /><rect x="272" y="160" width="22" height="26" rx="3" /><rect x="304" y="160" width="22" height="26" rx="3" /><rect x="272" y="206" width="22" height="26" rx="3" /><rect x="304" y="206" width="22" height="26" rx="3" /><rect x="358" y="204" width="18" height="24" rx="3" /></g>
      <g fill="#8a5a33"><rect x="56" y="300" width="24" height="50" rx="3" /><rect x="136" y="296" width="24" height="54" rx="3" /><rect x="210" y="304" width="22" height="46" rx="3" /><rect x="294" y="298" width="24" height="52" rx="3" /></g>
      <rect y="350" width={W} height="30" fill="#e5dccf" /><rect y="380" width={W} height="90" fill="#6d6f86" /><rect y="376" width={W} height="6" fill="#bdb6aa" /><g>{dashes}</g>
      <g><rect x="352" y="274" width="6" height="86" fill="#575a70" /><circle cx="355" cy="272" r="12" fill="#ffe27a" /></g><g><rect x="28" y="286" width="6" height="74" fill="#575a70" /><circle cx="31" cy="284" r="11" fill="#ffe27a" /></g>
      <Tree x={178} y={358} s={0.55} />
    </Svg>
  );
}
function Lucht() {
  return (
    <Svg>
      <Sky id="lucht" top="#6fc4ff" bottom="#ffe9f5" />
      <Sun x={320} y={92} r={26} />
      <g fill="none" stroke-width="14" opacity=".55" transform="translate(0 40)"><path d="M-30 330Q200 70 430 330" stroke="#ff6f6f" /><path d="M-30 344Q200 92 430 344" stroke="#ffb14d" /><path d="M-30 358Q200 114 430 358" stroke="#ffe24d" /><path d="M-30 372Q200 136 430 372" stroke="#5ed48f" /><path d="M-30 386Q200 158 430 386" stroke="#4db8ff" /><path d="M-30 400Q200 180 430 400" stroke="#a98bff" /></g>
      <Cloud x={70} y={80} s={1.4} d={1} /><Cloud x={240} y={160} s={1.1} d={2} /><Cloud x={110} y={250} s={1.2} d={0} /><Cloud x={330} y={300} s={1.3} d={1} /><Cloud x={60} y={380} s={1.6} d={2} /><Cloud x={260} y={430} s={1.5} d={0} />
    </Svg>
  );
}
function Nacht() {
  return (
    <Svg>
      <Sky id="nacht" top="#101a4a" bottom="#3a3f86" />
      <Stars pts={[[40, 40, 2], [90, 90, 1.5], [150, 36, 2.2], [210, 76, 1.6], [270, 30, 2], [350, 80, 1.8], [380, 150, 1.5], [60, 160, 1.7], [120, 200, 1.4], [330, 210, 2], [250, 160, 1.4], [20, 240, 1.6]]} />
      <Moon x={300} y={100} r={34} />
      <Hill d="M0 300Q90 250 190 292T400 270V470H0Z" fill="#232c6b" />
      <g fill="#171f52"><rect x="30" y="268" width="40" height="40" /><path d="M24 270L50 244L76 270Z" /><rect x="100" y="282" width="30" height="30" /><path d="M96 284L115 266L134 284Z" /><rect x="310" y="262" width="44" height="46" /><path d="M304 264L332 236L360 264Z" /></g>
      <g fill="#ffe27a"><rect x="40" y="280" width="9" height="11" /><rect x="110" y="292" width="8" height="10" /><rect x="324" y="274" width="10" height="12" /><rect x="340" y="288" width="8" height="10" /></g>
      <Hill d="M0 350Q110 326 220 352T400 340V470H0Z" fill="#1b2459" />
      <Hill d="M0 410Q100 392 210 414T400 404V470H0Z" fill="#141b47" />
      <g fill="#ffe86a"><circle cx="80" cy="380" r="3" class="rd-twinkle t1" /><circle cx="240" cy="360" r="3" class="rd-twinkle t0" /><circle cx="330" cy="398" r="3" class="rd-twinkle t2" /><circle cx="160" cy="425" r="3" class="rd-twinkle t1" /></g>
    </Svg>
  );
}
function Sneeuw() {
  const flakes = [];
  for (let i = 0; i < 16; i++) flakes.push(<circle key={i} cx={(i * 71) % 400} cy={(i * 37) % 300} r={2 + (i % 3)} fill="#fff" class={'rd-snow s' + (i % 4)} />);
  return (
    <Svg>
      <Sky id="sneeuw" top="#bcd4ee" bottom="#f4f9ff" />
      <Cloud x={90} y={64} s={1.2} d={1} o={0.9} /><Cloud x={290} y={100} s={1} d={2} o={0.9} />
      <Hill d="M0 250Q100 214 210 246T400 230V470H0Z" fill="#e9f2fb" />
      <Pine x={60} y={290} s={1.1} a="#3b7f6a" b="#4a9479" snow /><Pine x={130} y={300} s={0.8} a="#3b7f6a" b="#4a9479" snow /><Pine x={330} y={292} s={1.25} a="#3b7f6a" b="#4a9479" snow /><Pine x={385} y={306} s={0.8} a="#3b7f6a" b="#4a9479" snow />
      <Hill d="M0 320Q120 296 230 324T400 312V470H0Z" fill="#fff" />
      <Hill d="M0 390Q110 366 220 394T400 382V470H0Z" fill="#f2f8ff" />
      <path d="M0 440Q120 424 230 444T400 436V470H0Z" fill="#e3eefa" />
      <g>{flakes}</g>
    </Svg>
  );
}
function Kasteel() {
  return (
    <Svg>
      <Sky id="kasteel" top="#a9ccff" bottom="#fdeeff" />
      <Sun x={64} y={66} r={20} /><Cloud x={270} y={60} d={1} /><Cloud x={170} y={120} s={0.6} d={2} />
      <Hill d="M0 250Q90 208 190 244T400 228V470H0Z" fill="#c1e6a4" />
      <g>
        <rect x="60" y="168" width="64" height="150" fill="#cfc6e8" /><path d="M52 170H132V150H122V160H108V150H98V160H84V150H74V160H60V150H52Z" fill="#cfc6e8" />
        <rect x="276" y="168" width="64" height="150" fill="#cfc6e8" /><path d="M268 170H348V150H338V160H324V150H314V160H300V150H290V160H276V150H268Z" fill="#cfc6e8" />
        <rect x="120" y="190" width="160" height="128" fill="#e1d9f5" /><path d="M120 192H280V172H270V182H252V172H242V182H224V172H214V182H196V172H186V182H168V172H158V182H140V172H130V182H120Z" fill="#e1d9f5" />
        <rect x="150" y="94" width="100" height="100" fill="#cfc6e8" /><path d="M140 96L200 30L260 96Z" fill="#ff6fa8" /><path d="M200 30V6" stroke="#8a5a33" stroke-width="3" /><path d="M200 6L226 14L200 22Z" fill="#ffd23f" />
        <path d="M60 170L92 120L124 170Z" fill="#7a5cff" /><path d="M276 170L308 120L340 170Z" fill="#7a5cff" />
        <path d="M168 318V250Q200 214 232 250V318Z" fill="#8a5a33" /><path d="M200 232V318" stroke="#6b4325" stroke-width="3" />
        <rect x="84" y="206" width="16" height="30" rx="8" fill="#6d5aa8" /><rect x="300" y="206" width="16" height="30" rx="8" fill="#6d5aa8" /><rect x="185" y="124" width="30" height="40" rx="15" fill="#6d5aa8" />
      </g>
      <Hill d="M0 318Q120 300 240 322T400 312V470H0Z" fill="#8cd57f" />
      <path d="M0 360Q120 344 240 364T400 356V400H0Z" fill="#5ab8ef" opacity=".85" /><path d="M170 318H230L250 470H150Z" fill="#c79a62" />
      <Hill d="M0 410Q110 392 220 414T400 404V470H0Z" fill="#6cc277" />
      <Flowers xs={[30, 100, 300, 370]} y={440} />
    </Svg>
  );
}

const ART: Record<string, () => JSX.Element> = {
  bos: Bos, zee: Zee, strand: Strand, huis: Huis, tuin: Tuin, kamer: Kamer, keuken: Keuken, school: School, straat: Straat, lucht: Lucht, nacht: Nacht, sneeuw: Sneeuw, wei: Wei, kasteel: Kasteel,
};
export function SceneArt(p: { scene?: string }) {
  const A = ART[p.scene || 'tuin'] || Tuin;
  return <A />;
}
