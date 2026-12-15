// Generates the Pitbox app icon: a pinion meshing with a big spur gear,
// white outlines on a dark gradient. Usage:
//   node scripts/icon/make-icon.mjs assets/images/icon.svg
// The defaults are the shipped icon. assets/images/icon.png is a 1024px
// render of that SVG (any SVG renderer, e.g. @resvg/resvg-js).
// Options: --pinion-teeth N --spur-teeth N --pinion-r PX --stroke PX
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const out = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) ?? 'icon.svg';

const SIZE = 1024;
const pinionTeeth = opt('--pinion-teeth', 18);
const spurTeeth = opt('--spur-teeth', 57);
const pinionPitchR = opt('--pinion-r', 300);
const stroke = opt('--stroke', 12);

const m = (2 * pinionPitchR) / pinionTeeth; // module, in px
const spurPitchR = (m * spurTeeth) / 2;
// A touch of extra centre distance keeps the drawn (non-involute) teeth
// from crossing each other.
const centerDist = pinionPitchR + spurPitchR + 0.5 * m;

// Spur centre sits off the bottom-left corner; the pinion sits right of
// centre and runs off the right edge, like the sketch.
const spurC = { x: -230, y: 1270 };
const aimAt = { x: 800, y: 600 };
const theta = Math.atan2(aimAt.y - spurC.y, aimAt.x - spurC.x);
const pinC = {
  x: spurC.x + centerDist * Math.cos(theta),
  y: spurC.y + centerDist * Math.sin(theta),
};

// Builds a closed outline from polar points and rounds every corner, so
// teeth get soft tips and filleted roots instead of sharp angles.
function gearPath(c, pitchR, teeth, phase) {
  const tipR = pitchR + m;
  const rootR = pitchR - 1.25 * m;
  const step = (2 * Math.PI) / teeth;
  // A low flank angle gives chunky, rounded teeth rather than spikes.
  const tan20 = Math.tan((12 * Math.PI) / 180);
  // Half-widths of a tooth (as angles) at root, pitch and tip, with a
  // little backlash so the outlines never touch.
  const halfPitch = (step / 4) * 0.82;
  const halfRoot = halfPitch + (1.25 * m * tan20) / pitchR;
  const halfTip = Math.max(halfPitch - (m * tan20) / pitchR, halfPitch * 0.45);
  const xy = (r, a) => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a), r: 0 });

  const pts = [];
  for (let k = 0; k < teeth; k++) {
    const a = phase + k * step;
    const rootRound = 0.45 * m;
    const tipRound = 0.6 * m;
    pts.push({ ...xy(rootR, a - halfRoot), r: rootRound });
    pts.push({ ...xy(tipR, a - halfTip), r: tipRound });
    pts.push({ ...xy(tipR, a + halfTip), r: tipRound });
    pts.push({ ...xy(rootR, a + halfRoot), r: rootRound });
    // The bottom land between teeth, as a few points on the root circle.
    const gapStart = a + halfRoot;
    const gapEnd = a + step - halfRoot;
    for (let i = 1; i < 10; i++) pts.push(xy(rootR, gapStart + ((gapEnd - gapStart) * i) / 10));
  }

  const f = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const toward = (p, q, d) => {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    return { x: p.x + ((q.x - p.x) / len) * d, y: p.y + ((q.y - p.y) / len) * d };
  };
  let d = '';
  pts.forEach((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    if (!p.r) {
      d += `${i === 0 ? 'M' : 'L'} ${f(p)} `;
      return;
    }
    const d1 = Math.min(p.r, Math.hypot(prev.x - p.x, prev.y - p.y) / 2);
    const d2 = Math.min(p.r, Math.hypot(next.x - p.x, next.y - p.y) / 2);
    const a1 = toward(p, prev, d1);
    const a2 = toward(p, next, d2);
    d += `${i === 0 ? 'M' : 'L'} ${f(a1)} Q ${f(p)} ${f(a2)} `;
  });
  return d + 'Z';
}
// Spur: a gap faces the pinion. Pinion: a tooth faces the spur.
const spurPhase = theta + Math.PI / spurTeeth;
const pinPhase = theta + Math.PI;

const spur = gearPath(spurC, spurPitchR, spurTeeth, spurPhase);
const pinion = gearPath(pinC, pinionPitchR, pinionTeeth, pinPhase);

const spurRootR = spurPitchR - 1.25 * m;
const pinRootR = pinionPitchR - 1.25 * m;
const boreR = pinRootR * 0.32;
const hubR = pinRootR * 0.62;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#3a3a3e"/>
      <stop offset="0.55" stop-color="#121214"/>
      <stop offset="1" stop-color="#000000"/>
    </linearGradient>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
  <g fill="none" stroke="#ffffff" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round">
    <path d="${spur}"/>
    <circle cx="${spurC.x}" cy="${spurC.y}" r="${(spurRootR - 110).toFixed(1)}" stroke-opacity="0.35"/>
    <path d="${pinion}"/>
    <circle cx="${pinC.x.toFixed(1)}" cy="${pinC.y.toFixed(1)}" r="${hubR.toFixed(1)}" stroke-opacity="0.35"/>
    <circle cx="${pinC.x.toFixed(1)}" cy="${pinC.y.toFixed(1)}" r="${boreR.toFixed(1)}"/>
  </g>
</svg>
`;

writeFileSync(out, svg);
console.log(`wrote ${out}: module ${m.toFixed(1)}px, spur R ${spurPitchR.toFixed(0)}, pinion centre ${pinC.x.toFixed(0)},${pinC.y.toFixed(0)}`);
