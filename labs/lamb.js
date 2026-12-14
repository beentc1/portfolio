/* Labs 첫 화면의 아기 양 무한 루프. 원본: github.com/beentc1/2027-LAMB 의 index.html.
   원본의 Auto처럼 ASCII → Mono W → Pixel → Mono R이 9초 동안 차례로 바뀌며 반복한다. 원본의 Random처럼
   스타일이 바뀔 때 픽셀 크기도 같이 바뀐다. 조절 패널과 저장만 뺐다. 비율은 피그마 2026-2 1890:8927과 같다(1566 x 1542). */
{
const view = document.getElementById('lamb');
const mainCtx = view.getContext('2d');
let ctx = mainCtx;          // 전환하는 동안 잠깐 다른 버퍼를 가리킨다
const BG = '#000', WHITE = '#f7fafc';
// the lambs are the only colour on the page: a loud, saturated red; everything else is black and white
const CORAL = [212, 48, 52], DEEP = [156, 30, 36], OUT = '#4a1214', EYE = '#220608';

const src = document.createElement('canvas');
const sg = src.getContext('2d', { willReadFrequently: true });

let COLS = 0, ROWS = 0, cell = 0, scan = null;

const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Seamless loop: every motion repeats a whole number of times in LOOP seconds,
// so a recording of exactly LOOP seconds plays end-to-start without a seam.
const LOOP = 9, W1 = Math.PI * 2 / LOOP;
const breeze = t => Math.pow(0.5 + 0.5 * Math.sin(t * W1 + 0.6), 6) * Math.sin(t * W1 + 1.1); // one gust per loop, leaning every flame together
// Halftone floor lit by the candles: dots are biggest and warmest next to the flames and thin out
// into darkness with distance (inverse-square-ish falloff measured on the ground, not on the screen).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
const D0 = 75, NB = 6; // D0: falloff distance; NB: warm-to-grey colour steps for the floor dots
const FLOOR = Array.from({ length: NB }, (_, b) => mix([60, 60, 60], [240, 240, 240], b / (NB - 1)));
// 자리는 올림한 칸 수가 아니라 캔버스의 실제 크기(소수 칸)로 잡는다. 픽셀 크기가 바뀌어도 그림이 밀리지 않는다
const geom = c => place(view.width / c, view.height / c);
const place = (W, H) => ({ S: Math.min(W * 0.34 / R, H * 0.66 / (R * 0.45 * 2.2 + 50 * LS)), cx: W / 2, cy: H * 0.5185 })   /* 원본은 0.6. 피그마 화면 위치에 맞췄다 */;
function lightAt(sx, sy, g) {          // illumination (0–1) of the ground seen at screen point sx, sy
  const Z = (sy - g.cy) / (g.S * 0.45), mz = Math.max(0.15, 1 + 0.18 * Z / R), X = (sx - g.cx) / (mz * g.S);
  return 1 / (1 + (X * X + Z * Z) / (D0 * D0));
}
const tone = (E, x, y) => 0.02 + 0.62 * Math.pow(E, 1.15) + BAYER[((y & 3) << 2) | (x & 3)] * 0.14;
const bucket = E => Math.min(NB - 1, Math.floor(Math.pow(E, 0.8) * NB));
let floorE = new Float32Array(0);
const bgc = document.createElement('canvas');

/* ---------- 2.5D lamb: spheres + limbs in world space, projected ---------- */
const R = 100, BY = 13.2, LS = 1.45; // BY: body height, follows leg length // LS: lamb size relative to the ring

// candlelight: one point light hovering over the candle cluster
const LH = 36, KMAX = 2.4;
const layers = {};
function layer(name, W, H) {
  const L = layers[name] || (layers[name] = document.createElement('canvas'));
  if (L.width !== W || L.height !== H) { L.width = W; L.height = H; }
  return L;
}

function buildLamb(X, Z, fx, fz, ph) {
  const s = Math.sin(ph), co = Math.cos(ph);
  const hop = 13 * Math.pow(Math.max(0, s), 0.8), lift = hop;
  const pitch = 0.17 * co, cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rx = -fz, rz = fx;
  const bob = 1.4 * Math.sin(ph + 1.2);
  const W3 = (u, v, w) => {
    const vv = v - BY, u2 = u * cp - vv * sp, v2 = u * sp + vv * cp + BY;
    return [X + (fx * u2 + rx * w) * LS, v2 * LS + hop, Z + (fz * u2 + rz * w) * LS];
  };
  const prims = [];
  const ball = (u, v, w, r) => { const p = W3(u, v, w); prims.push({ b: true, p, r: r * LS, z: p[2] }); };
  const legs = [];
  const limb = (pts, w, list = prims, ws) => list.push({ b: false, pts, w: w * LS, ws: ws && ws.map(v => v * LS), z: pts.reduce((a, q) => a + q[2], 0) / pts.length });

  // baby-lamb proportions: short, deep body; thick short neck; big round head; short blunt muzzle
  [[-6.2, .4, 5.6], [-1.8, 0, 6.2], [2.6, .4, 6.2], [6.2, 1.6, 5.8]].forEach(([u, v, r]) => ball(u, BY + v, 0, r));
  ball(8.6, BY + 4 + bob * .5, 0, 4.4);
  ball(10.6, BY + 7.6 + bob, 0, 5.3);
  ball(14.1, BY + 5.9 + bob, 0, 2.9);
  ball(-11.2, BY + 2.4 + Math.sin(ph * 4) * .9, 0, 2.1);
  // ears stick straight out to the sides, a touch droopy, and flap with every bounce
  for (const sd of [-1, 1]) {
    const flap = -0.4 + 0.9 * Math.sin(ph + 2.2 + sd * 0.4);
    limb([W3(10.2, BY + 9.6 + bob, sd * 3.6), W3(9.4, BY + 9.2 + flap * 0.6 + bob, sd * 6.4), W3(8.8, BY + 8.6 + flap + bob, sd * 8.6)], 2.7);
  }
  // legs: gallop/leap cycle, near and far pairs slightly out of step
  for (const sd of [-1, 1]) {
    const lag = sd > 0 ? 0 : 0.45, ss = Math.sin(ph - lag), cc = Math.cos(ph - lag);
    for (const front of [true, false]) {
      const hu = front ? 6.8 : -5.6, hv = BY - 2, w = sd * 2.6;
      const L1 = 5.6, L2 = 5.2, L3 = 1.4;   // upper leg, cannon bone, pastern (same overall length as before)
      const a = front ? 0.3 + 0.5 * ss : -0.08 - 0.42 * ss;   // hind legs: smaller forward reach so they stop short of the forelegs
      const b = front ? -(0.3 + 0.8 * Math.max(0, cc)) : 0.12 + 0.45 * Math.max(0, -cc);
      // lamb leg anatomy: muscled upper leg → knobbly knee / hock → slim straight cannon → small fetlock knob
      // → short pastern tipped forward → neat hoof
      const ku = hu + Math.sin(a) * L1, kv = hv - Math.cos(a) * L1;                // knee (front) / hock (hind)
      const fu = ku + Math.sin(a + b) * L2, fv = kv - Math.cos(a + b) * L2;        // fetlock
      const pa = a + b + (front ? 0.55 : 0.45);                                    // pastern angles forward
      const tu = fu + Math.sin(pa) * L3, tv = fv - Math.cos(pa) * L3;              // hoof
      const mu = hu + Math.sin(a) * L1 * 0.35, mv = hv - Math.cos(a) * L1 * 0.35;  // muscle bulge on the upper leg
      const cu = (ku + fu) / 2, cv = (kv + fv) / 2;                                // mid-cannon
      limb([W3(hu, hv, w), W3(mu, mv, w), W3(ku, kv, w), W3(cu, cv, w), W3(fu, fv, w), W3(tu, tv, w)], 2.75, legs,
        front ? [3.6, 3.9, 2.75, 2.1, 2.35, 2.5]     // forearm, carpus knob, cannon, fetlock, hoof
              : [3.9, 4.6, 2.7, 2.1, 2.35, 2.5]);    // the hind gaskin is heavier
    }
  }

  prims.sort((a, b) => a.z - b.z);
  legs.sort((a, b) => a.z - b.z);
  return { X, Z, fx, fz, rx, rz, hop, lift, bob, W3, prims, legs };
}

function drawLamb(c0, P, L, W, H, pix, fl = 1) {
  const { X, Z, fz, rz, bob, W3, prims, legs } = L;
  const shade = z => mix(CORAL, DEEP, clamp(0.5 - (z - Z) / (10 * LS), 0, 1) * 0.8);
  // draw into a scratch layer so the candlelight can be laid over the lamb only
  const lay = layer(pix ? 'lambP' : 'lambS', W, H), c = lay.getContext('2d');
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  const grow = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const q of prims) if (q.b) { const [x, y, m] = P(...q.p); grow(x, y, (q.r + 2) * m); } else for (const p of q.pts) { const [x, y, m] = P(...p); grow(x, y, (q.w + 2) * m); }
  for (const q of legs) for (const p of q.pts) { const [x, y, m] = P(...p); grow(x, y, (q.w + 2) * m); }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return;
  c.clearRect(x0, y0, x1 - x0, y1 - y0);

  const ow = pix ? 0.9 : 0.75;
  c.lineCap = 'round'; c.lineJoin = 'round';
  const trace = q => {
    const pts = q.pts.map(p => P(...p));
    c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    return pts[0][2];
  };
  const circle = (q, grow) => { const [x, y, m] = P(...q.p); c.beginPath(); c.arc(x, y, (q.r + grow) * m, 0, 7); };
  // 1) silhouette: every part, slightly fattened, in the line colour → one outline around the whole lamb
  c.fillStyle = OUT; c.strokeStyle = OUT;
  // a tapered limb: a disc at every joint joined by trapezoids, each filled on its own so overlaps never cancel
  const taper = (q, grow) => {
    const pts = q.pts.map(p => P(...p)), rad = i => (q.ws[i] / 2 + grow) * pts[i][2];
    pts.forEach(([x, y], i) => {
      c.beginPath(); c.arc(x, y, rad(i), 0, 7); c.fill();
      if (!i) return;
      const [x0, y0] = pts[i - 1], r0 = rad(i - 1), r1 = rad(i), L = Math.hypot(x - x0, y - y0) || 1;
      const nx = -(y - y0) / L, ny = (x - x0) / L;
      c.beginPath(); c.moveTo(x0 + nx * r0, y0 + ny * r0); c.lineTo(x + nx * r1, y + ny * r1);
      c.lineTo(x - nx * r1, y - ny * r1); c.lineTo(x0 - nx * r0, y0 - ny * r0); c.closePath(); c.fill();
    });
  };
  for (const q of [...legs, ...prims]) {
    if (q.b) { circle(q, ow); c.fill(); }
    else if (q.ws) taper(q, ow);
    else { const m = trace(q); c.lineWidth = (q.w + ow * 2) * m; c.stroke(); }
  }
  // 2) fills on top, no inner lines: legs first so they always tuck under the wool
  for (const q of [...legs, ...prims]) {
    if (q.b) { circle(q, 0); c.fillStyle = shade(q.z); c.fill(); }
    else if (q.ws) { c.fillStyle = shade(q.z); taper(q, 0); }
    else { const m = trace(q); c.strokeStyle = shade(q.z); c.lineWidth = q.w * m; c.stroke(); }
  }
  // closed, sleepy eyes on whichever side faces us, and a little nose
  c.fillStyle = EYE; c.strokeStyle = EYE;
  for (const sd of [-1, 1]) {
    if (fz * 0.45 + rz * sd * 0.75 < 0.08) continue;
    const [x, y, m] = P(...W3(13.5, BY + 8.7 + bob, sd * 2.9));
    if (pix) { c.beginPath(); c.arc(x, y, 0.8 * m, 0, 7); c.fill(); }
    else { c.lineWidth = 0.6 * m; c.beginPath(); c.arc(x, y - 0.6 * m, 1.1 * m, 0.4, Math.PI - 0.4); c.stroke(); }
  }
  if (fz > -0.3) { const [x, y, m] = P(...W3(16.9, BY + 6.2 + bob, 0)); c.beginPath(); c.arc(x, y, 0.6 * m, 0, 7); c.fill(); }

  // light: warm on the side facing the candles, falling into shadow on the far side
  const [cx, cy, m] = P(X, (BY + 4) * LS + L.lift, Z), [lx, ly] = P(0, LH, 0);
  let dx = lx - cx, dy = ly - cy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const rl = 20 * LS * m;
  const g = c.createLinearGradient(cx + dx * rl, cy + dy * rl, cx - dx * rl, cy - dy * rl);
  g.addColorStop(0, `rgba(240,110,100,${(0.5 * fl).toFixed(3)})`); g.addColorStop(0.36, 'rgba(240,100,90,0)');
  g.addColorStop(0.5, 'rgba(20,0,4,0.08)'); g.addColorStop(1, 'rgba(12,0,3,0.7)');
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = g; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.globalCompositeOperation = 'source-over';
  c0.drawImage(lay, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
}

// Cast shadows: every part of a lamb projected along the ray from the
// candle light to the ground, so the shadows stretch outward, legs and all, and lift away on a hop.
function castShadows(c, P, S, W, H, lambs, pix, lights) {
  lights.forEach(([lx, lh, lz], li) => {
    const lay = layer((pix ? 'shP' : 'shS') + li, W, H), s = lay.getContext('2d');
    s.clearRect(0, 0, W, H);
    s.fillStyle = '#000'; s.strokeStyle = '#000'; s.lineCap = 'round'; s.lineJoin = 'round';
    const G = p => { const k = Math.min(KMAX, lh / Math.max(0.01, lh - p[1])); return [lx + (p[0] - lx) * k, lz + (p[2] - lz) * k, k]; };
    const blob = (X, Z, r, k) => {
      const [x, y, m] = P(X, 0, Z), e = 1 + (k - 1) * 0.6;
      s.save(); s.translate(x, y); s.scale(1, 0.45); s.rotate(Math.atan2(Z - lz, X - lx));
      s.beginPath(); s.ellipse(0, 0, r * k * m * e, r * k * m, 0, 0, 7); s.fill(); s.restore();
    };
    for (const L of lambs) {
      // soft contact shadow under the hooves, fading as the lamb leaves the ground
      const [fx, fy, fm] = P(L.X, 0, L.Z), c0 = clamp(1 - L.hop / 8, 0, 1);
      if (c0 > 0) { s.globalAlpha = c0; s.beginPath(); s.ellipse(fx, fy, 11 * LS * fm, 4 * LS * fm, 0, 0, 7); s.fill(); s.globalAlpha = 1; }
      for (const q of [...L.legs, ...L.prims]) {
        if (q.b) { const [X, Z, k] = G(q.p); blob(X, Z, q.r, k); }
        else {
          const g = q.pts.map(G), k = g.reduce((a, v) => a + v[2], 0) / g.length;
          s.beginPath(); g.forEach(([X, Z], i) => { const [x, y] = P(X, 0, Z); i ? s.lineTo(x, y) : s.moveTo(x, y); });
          s.lineWidth = q.w * k * P(L.X, 0, L.Z)[2] * 0.8; s.stroke();
        }
      }
    }
    // shadows are deepest near the flame and dissolve into the dark further out
    const [ox, oy] = P(0, 0, 0), far = R * KMAX * 1.15 * S;
    s.globalCompositeOperation = 'destination-in';
    s.save(); s.translate(ox, oy); s.scale(1, 0.45);
    const rg = s.createRadialGradient(0, 0, 0, 0, 0, far);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.4, 'rgba(0,0,0,0.85)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = rg; s.fillRect(-far, -far, far * 2, far * 2); s.restore();
    s.globalCompositeOperation = 'source-over';
    // two flames → two overlapping shadows: a dark core where both agree, a softer fringe where one does
    c.save(); c.globalAlpha = pix ? 0.55 : 0.5;
    if (!pix && 'filter' in c) c.filter = `blur(${Math.max(1, S * 1.2).toFixed(1)}px)`;
    c.drawImage(lay, 0, 0); c.restore();
  });
}

/* ---------- candles at the centre (丁 = a small, living fire) ---------- */
const CANDLES = [
  // three candles — tall, medium, short — in a loose triangle
  [-11, -7, 6.4, 40], [12, -9, 6.2, 27], [1, 10, 6.6, 15],
// mid size: the shortest about one lamb-leg segment, the tallest a little over two
].map(([X, Z, r, h], i) => ({ X: X * 0.9, Z: Z * 0.9,   /* spread a little wider so each pillar reads as its own sprite */ r: r * 0.58, h: h * 0.48 + 2, s: i * 2.39 + 0.7,
  drips: [[-0.5, 0.16 + (i % 3) * 0.09], [0.28, 0.08 + (i % 2) * 0.15], [0.62, 0.05 + (i % 4) * 0.04]] }));

// Layered noise per flame: fast flutter, slow sway, a shared breeze that leans every flame together,
// and now and then a brief dip, the way real candle flames gutter and recover.
function flicker(t, s) {
  const n = Math.sin(t * W1 * 10 + s) * 0.5 + Math.sin(t * W1 * 18 + s * 2.1) * 0.3 + Math.sin(t * W1 * 34 + s * 3.3) * 0.2;
  const sway = Math.sin(t * W1 * 2 + s) * 0.6 + Math.sin(t * W1 * 4 + s * 1.4) * 0.4;
  const gust = breeze(t);
  const ph = ((t * 2 / LOOP + s * 0.13) % 1 + 1) % 1;   // two dips per loop
  const dip = ph < 0.07 ? 1 - 0.38 * Math.sin(ph / 0.07 * Math.PI) : 1;
  return {
    h: (1 + 0.1 * n + 0.28 * Math.abs(gust)) * dip,
    lean: 0.38 * sway + 0.16 * n + 1.5 * gust,
    jit: 0.2 * Math.sin(t * W1 * 44 + s * 5) + 0.1 * Math.sin(t * W1 * 67 + s),
    glow: (0.86 + 0.09 * n + 0.08 * Math.abs(gust)) * (0.75 + 0.25 * dip),
  };
}

function flameShape(c, x, y, H, W, lean, jit) {
  const tx = x + lean + jit, ty = y - H;
  c.beginPath();
  c.moveTo(tx, ty);
  c.bezierCurveTo(x + lean * 0.5 + W * 0.55, y - H * 0.62, x + W * 1.08, y - W * 0.9, x, y + W * 0.6);
  c.bezierCurveTo(x - W * 1.08, y - W * 0.9, x + lean * 0.5 - W * 0.55, y - H * 0.62, tx, ty);
  c.closePath();
}

function candle(c, P, cd, t, pix) {
  const [bx, by, m] = P(cd.X, 0, cd.Z), [tx, ty] = P(cd.X, cd.h, cd.Z);
  const rx = cd.r * m, ry = rx * 0.45, lw = Math.max(1, 0.3 * m);
  // wax body: soft cylinder, lit from the left
  const gr = c.createLinearGradient(bx - rx, 0, bx + rx, 0);
  // wax sits a few steps below the flames so the white of the fire stays the brightest thing on screen
  gr.addColorStop(0, '#b4b4b4'); gr.addColorStop(0.45, '#8c8c8c'); gr.addColorStop(1, '#4a4a4a');
  c.beginPath();
  c.moveTo(tx - rx, ty); c.lineTo(bx - rx, by);
  c.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true);
  c.lineTo(tx + rx, ty);
  c.ellipse(tx, ty, rx, ry, 0, 0, Math.PI, true);
  c.fillStyle = gr; c.fill();
  c.strokeStyle = '#8c8c8c'; c.lineWidth = lw; c.stroke();
  // warm light falling on the upper wax
  const top = c.createLinearGradient(0, ty, 0, ty + Math.min(by - ty, 8 * m));
  top.addColorStop(0, 'rgba(255,255,255,0.3)'); top.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = top; c.fillRect(tx - rx, ty, rx * 2, Math.min(by - ty, 8 * m));
  // melted drips running down the front
  c.fillStyle = '#c4c4c4';
  for (const [fx, len] of cd.drips) {
    const w = rx * 0.24, dx = tx + fx * rx, y0 = ty + ry * Math.sqrt(1 - fx * fx) - w * 0.3;
    const y1 = y0 + len * (by - ty);
    c.beginPath(); c.moveTo(dx - w / 2, y0); c.lineTo(dx - w / 2, y1);
    c.arc(dx, y1, w / 2, Math.PI, 0, true); c.lineTo(dx + w / 2, y0); c.fill();
  }
  // top with a glowing pool of wax
  c.fillStyle = '#b0b0b0'; c.beginPath(); c.ellipse(tx, ty, rx, ry, 0, 0, 7); c.fill();
  c.strokeStyle = '#bdbdbd'; c.lineWidth = lw; c.stroke();
  c.fillStyle = '#d6d6d6'; c.beginPath(); c.ellipse(tx, ty + ry * 0.12, rx * 0.7, ry * 0.6, 0, 0, 7); c.fill();

  // flame
  const f = flicker(t, cd.s);
  // flames are drawn larger in pixel art so they read at a few pixels
  // plump teardrops, not spikes
  const W = 1.75 * m * (pix ? 2.4 : 1), H = (4.6 + cd.r * 0.7) * m * f.h * (pix ? 1.5 : 1), base = ty - 0.9 * m;
  const lean = f.lean * W, jit = f.jit * W;
  c.strokeStyle = '#2a2a2a'; c.lineWidth = Math.max(1, 0.5 * m);
  c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + lean * 0.08, base + W * 0.2); c.stroke();

  // warm halo (tints instead of bleaching the blue), then a tight bloom hugging the flame
  const gx = tx + lean * 0.5, gy = base - H * 0.45, gR = H * 1.9 * f.glow;
  const glow = c.createRadialGradient(gx, gy, 0, gx, gy, gR);
  glow.addColorStop(0, 'rgba(255,255,255,0.22)'); glow.addColorStop(0.4, 'rgba(255,255,255,0.07)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow; c.fillRect(gx - gR, gy - gR, gR * 2, gR * 2);
  const bR = W * 2.4 * f.glow, bloom = c.createRadialGradient(gx, gy + H * 0.1, 0, gx, gy + H * 0.1, bR);
  bloom.addColorStop(0, 'rgba(255,255,255,0.3)'); bloom.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = bloom; c.fillRect(gx - bR, gy + H * 0.1 - bR, bR * 2, bR * 2);

  c.fillStyle = '#d6d6d6'; flameShape(c, tx, base, H * 1.05, W * 1.1, lean, jit); c.fill();
  c.fillStyle = '#ececec'; flameShape(c, tx, base, H * 0.9, W * 0.88, lean * 0.92, jit * 0.8); c.fill();
  c.fillStyle = '#e8e8e8'; flameShape(c, tx, base + W * 0.1, H * 0.66, W * 0.62, lean * 0.8, jit * 0.5); c.fill();
  c.fillStyle = '#ffffff'; flameShape(c, tx, base + W * 0.22, H * 0.38, W * 0.38, lean * 0.6, jit * 0.3); c.fill();
  if (!pix) {
    c.fillStyle = 'rgba(70,70,70,0.5)'; c.beginPath(); c.ellipse(tx, base + W * 0.32, W * 0.55, W * 0.3, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(30,30,30,0.7)'; c.lineWidth = 0.35 * m;
    c.beginPath(); c.moveTo(tx, base + W * 0.4); c.lineTo(tx + lean * 0.12, base - W * 0.3); c.stroke();
  }
}

/* ---------- scene ---------- */
// overall brightness of the candle cluster right now (flutter, gusts and dips of every flame)
const lightLevel = t => CANDLES.reduce((a, cd) => a + flicker(t, cd.s).glow, 0) / CANDLES.length / 0.9;

function scene(c, W, H, t, pix) {
  const { S, cx, cy } = geom(cell);
  const fl = lightLevel(t);
  const lit = (X, Z) => clamp(fl / (1 + (X * X + Z * Z) / (D0 * D0)), 0, 1);
  const P = (X, Y, Z) => { const m = Math.max(0.15, 1 + 0.18 * Z / R) * S; /* never flips, even for shadows thrown far back */ return [cx + X * m, cy + Z * S * 0.45 - Y * m, m]; };
  const omega = W1;                    // one turn of the ring per loop

  if (!pix) {
    c.fillStyle = BG; c.fillRect(0, 0, W, H);
    c.globalAlpha = clamp(fl, 0, 1); c.drawImage(bgc, 0, 0); c.globalAlpha = 1;
  } else c.clearRect(0, 0, W, H);

  // dotted ring path: chalk dots that only show as far as the candlelight reaches them
  c.fillStyle = mix([40, 40, 40], [255, 255, 255], lit(R, 0) * 0.95);
  for (let j = 0; j < 56; j++) {
    const a = j / 56 * Math.PI * 2 + omega * t;
    const [x, y, m] = P(Math.cos(a) * R, 0, Math.sin(a) * R);
    c.beginPath(); c.arc(x, y, 0.8 * m, 0, 7); c.fill();
  }

  // warm pool of candlelight on the ground, breathing with the flames
  // (pixel mode already lights its floor dots, so the extra pool would only cover them)
  if (!pix) {
    const [gx, gy] = P(0, 0, 0), gr = 56 * S * fl;
    c.save(); c.translate(gx, gy); c.scale(1, 0.45);
    const rg = c.createRadialGradient(0, 0, 0, 0, 0, gr);
    rg.addColorStop(0, 'rgba(255,255,255,0.4)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.14)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(0, 0, gr, 0, 7); c.fill(); c.restore();
  }

  const items = [], lambs = [];
  for (let i = 0; i < 4; i++) {
    const th = omega * t + i * Math.PI / 2;
    const X = Math.cos(th) * R, Z = Math.sin(th) * R, ph = t * W1 * 14 + i * 1.9;   // 14 strides per loop
    const L = buildLamb(X, Z, -Math.sin(th), Math.cos(th), ph);
    lambs.push(L);
    items.push({ z: Z, draw: () => drawLamb(c, P, L, W, H, pix, fl) });
  }
  // the two tallest flames act as the lights; they sway and stretch with their flames, so the shadows quiver
  const lights = [CANDLES[0], CANDLES[2]].map(cd => {
    const f = flicker(t, cd.s);
    return [cd.X + f.lean * 2.2, 34 + 4 * (f.h - 1), cd.Z];
  });
  castShadows(c, P, S, W, H, lambs, pix, lights);
  for (const cd of CANDLES) items.push({ z: cd.Z, draw: () => candle(c, P, cd, t, pix) });
  items.sort((a, b) => a.z - b.z).forEach(it => it.draw());
}

/* ---------- true pixel-art renderer: solid pixels, a fixed 12-colour palette, banded light, 1-px outlines ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const GREYS = ['#000000', '#1f1f1f', '#424242', '#6e6e6e', '#a3a3a3', '#d6d6d6', '#ffffff'].map(hex);
const REDS = ['#2a0b0d', '#6e1c20', '#b0302f', '#d64a48', '#ea8a82'].map(hex);
const PAL = GREYS.concat(REDS);
const nearest = (r, g, b) => {
  let best = 0, bd = 1e9;
  for (let k = 0; k < PAL.length; k++) {
    const [pr, pg, pb] = PAL[k], dd = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11;
    if (dd < bd) { bd = dd; best = k; }
  }
  return best;
};
// light falls off in flat bands; only the seams between bands are dithered, the classic pixel-art look
const FLOOR_STEPS = 5;
function floorIdx(L, x, y) {
  const v = clamp(L, 0, 1) * (FLOOR_STEPS - 1), lo = Math.floor(v), f = v - lo;
  const edge = clamp((f - 0.5) * 3 + 0.5, 0, 1);            // flat in the middle of a band, dithered near the seam
  return Math.min(FLOOR_STEPS - 1, lo + (edge > BAYER[((y & 3) << 2) | (x & 3)] + 0.5 ? 1 : 0));
}
const oc = document.createElement('canvas'), og = oc.getContext('2d');
let out = null, idx = new Uint8Array(0), solid = new Uint8Array(0);

// the 12-colour pixel-art renderer (black-and-white plus five reds)
function renderPalette(t) {
  scene(sg, COLS, ROWS, t, true);
  if (!out || out.width !== COLS || out.height !== ROWS) {
    oc.width = COLS; oc.height = ROWS; out = og.createImageData(COLS, ROWS);
    idx = new Uint8Array(COLS * ROWS); solid = new Uint8Array(COLS * ROWS);
  }
  const d = sg.getImageData(0, 0, COLS, ROWS).data, fl = lightLevel(t);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const j = y * COLS + x, i = j * 4, a = d[i + 3] / 255, r = d[i], g = d[i + 1], b = d[i + 2];
    const L = Math.pow(floorE[j] * fl, 0.85);
    solid[j] = 0;
    if (a < 0.02) { idx[j] = floorIdx(L, x, y); continue; }
    if (r + g + b < 36) { idx[j] = floorIdx(L * (1 - a * 0.85), x, y); continue; }   // shadow: the floor darkens a band or two
    // anything see-through (glow, soft edges) is mixed over the lit floor, then snapped to the palette
    const fc = GREYS[floorIdx(L, x, y)];
    idx[j] = nearest(fc[0] + (r - fc[0]) * a, fc[1] + (g - fc[1]) * a, fc[2] + (b - fc[2]) * a);
    if (a >= 0.9) solid[j] = r > g + 50 ? 2 : 1;               // 2 = lamb, 1 = candle / other object
  }
  // 1-px outline hugging every solid sprite: dark red around the lambs, black around the candles
  const o = out.data;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const j = y * COLS + x;
    let k = idx[j];
    if (!solid[j]) {
      const n = (x > 0 && solid[j - 1]) | (x < COLS - 1 && solid[j + 1]) | (y > 0 && solid[j - COLS]) | (y < ROWS - 1 && solid[j + COLS]);
      if (n) {
        const red = (x > 0 && solid[j - 1] === 2) || (x < COLS - 1 && solid[j + 1] === 2) || (y > 0 && solid[j - COLS] === 2) || (y < ROWS - 1 && solid[j + COLS] === 2);
        k = red ? GREYS.length : 0;
      }
    }
    const [pr, pg, pb] = PAL[k], q = j * 4;
    o[q] = pr; o[q + 1] = pg; o[q + 2] = pb; o[q + 3] = 255;
  }
  og.putImageData(out, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(oc, 0, 0, COLS * cell, ROWS * cell);
}

// Two-tone (1-bit): every pixel is either ink or background. Brightness becomes the density of a fixed
// 4×4 dither pattern, light falls off in a few flat pattern bands, and sprites get a background-coloured outline.
const DUOS = [
  { name: 'black + red', bg: [0, 0, 0], ink: [214, 52, 56] },
  { name: 'black + white', bg: [0, 0, 0], ink: [240, 240, 240] },
];
let duo = 0;

function renderPixel(t) {
  scene(sg, COLS, ROWS, t, true);
  if (!out || out.width !== COLS || out.height !== ROWS) {
    oc.width = COLS; oc.height = ROWS; out = og.createImageData(COLS, ROWS);
    idx = new Uint8Array(COLS * ROWS); solid = new Uint8Array(COLS * ROWS);
  }
  const d = sg.getImageData(0, 0, COLS, ROWS).data, fl = lightLevel(t);
  // flat bands: the outer two stay pure background, then ~3/16, 6/16 and 9/16 ink toward the candles
  const band = (L, x, y) => { const k = floorIdx(L, x, y); return k <= 1 ? 0 : (k - 1) / (FLOOR_STEPS - 2) * 0.56; };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const j = y * COLS + x, i = j * 4, a = d[i + 3] / 255, r = d[i], g = d[i + 1], b = d[i + 2];
    const L = Math.pow(floorE[j] * fl, 0.85);
    let v;
    solid[j] = 0;
    if (a < 0.02) v = band(L, x, y);
    else if (r + g + b < 36) v = band(L * (1 - a * 0.85), x, y);           // shadow: a band or two darker
    else if (a >= 0.9 && r > g + 50) {                                        // lamb: solid ink, dark side thinned by dither
      v = clamp((r - 20) / 90, 0.5, 1); solid[j] = 2;                       // nearly solid; only the deepest shade breaks to a checker
    } else {
      const fv = band(L, x, y);                                               // see-through glow mixes with the floor
      v = fv + ((0.3 * r + 0.59 * g + 0.11 * b) / 255 - fv) * a;
      if (a >= 0.9) { solid[j] = 1; v = clamp(v * 1.5, 0.5, 1); }            // candles read as solid shapes too
    }
    idx[j] = v > BAYER[((y & 3) << 2) | (x & 3)] + 0.5 ? 1 : 0;
  }
  const o = out.data, { bg, ink } = DUOS[duo];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const j = y * COLS + x;
    let on = idx[j];
    // a one-pixel ring of background around every sprite keeps it legible against the dithered floor
    if (!solid[j] && ((x > 0 && solid[j - 1]) || (x < COLS - 1 && solid[j + 1]) || (y > 0 && solid[j - COLS]) || (y < ROWS - 1 && solid[j + COLS]))) on = 0;
    const c = on ? ink : bg, q = j * 4;
    o[q] = c[0]; o[q + 1] = c[1]; o[q + 2] = c[2]; o[q + 3] = 255;
  }
  og.putImageData(out, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(oc, 0, 0, COLS * cell, ROWS * cell);
}

/* ---------- screen texture: CRT glow, scanlines, vignette and a faint film grain ---------- */
const glowA = document.createElement('canvas'), glowB = document.createElement('canvas');
const vgc = document.createElement('canvas');            // vignette, rebuilt on resize (scanlines live on each grid)
const FX = { glow: 1, scan: 1, vig: 1, grain: 1, paper: 0.6 };   // strengths set from the panel

function buildFx() {
  const W = view.width, H = view.height;
  vgc.width = W; vgc.height = H;
  const v = vgc.getContext('2d');
  const vg = v.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  v.fillStyle = vg; v.fillRect(0, 0, W, H);
  buildPaper();
}

// ---- paper & ink: a static sheet texture (so the loop stays seamless) laid over the picture ----
// multiply layer: near-white with soft mottling, fine tooth and fibres → bright ink lies on a little unevenly
// screen layer: the tooth and fibres of a black sheet catching a trace of light → the dark ground isn't flat
const paperMul = document.createElement('canvas'), paperScr = document.createElement('canvas');
let paperKey = '';
function buildPaper() {
  const W = Math.ceil(view.width / 2), H = Math.ceil(view.height / 2), key = W + 'x' + H;
  if (key === paperKey) return;
  paperKey = key;
  let seed = 7;
  const r = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const noise = (cw, ch) => {
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'), im = g.createImageData(cw, ch);
    for (let i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = r() * 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  };
  const fibres = (g, colour) => {
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.strokeStyle = colour; g.lineWidth = 0.7; g.lineCap = 'round';
    for (let i = 0; i < W * H / 2200; i++) {
      const x = r() * W, y = r() * H, a = r() * 6.28, l = 6 + r() * 26, b = (r() - 0.5) * 1.4;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + b) * l * 0.5, y + Math.sin(a + b) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  };
  paperMul.width = W; paperMul.height = H;
  let g = paperMul.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true;
  g.globalCompositeOperation = 'multiply';
  for (const [div, a] of [[48, 0.26], [14, 0.16]]) { g.globalAlpha = a; g.drawImage(noise(Math.ceil(W / div) + 1, Math.ceil(H / div) + 1), 0, 0, W, H); }
  g.globalAlpha = 0.12; g.drawImage(noise(W, H), 0, 0);
  fibres(g, 'rgba(0,0,0,0.09)');
  paperScr.width = W; paperScr.height = H;
  g = paperScr.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true;
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.06; g.drawImage(noise(W, H), 0, 0);
  g.globalAlpha = 0.05; g.drawImage(noise(Math.ceil(W / 30) + 1, Math.ceil(H / 30) + 1), 0, 0, W, H);
  fibres(g, 'rgba(255,255,255,0.045)');
}
function paper() {
  if (!FX.paper) return;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = FX.paper;
  ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(paperMul, 0, 0, view.width, view.height);
  ctx.globalCompositeOperation = 'screen'; ctx.drawImage(paperScr, 0, 0, view.width, view.height);
  ctx.restore();
}

// phosphor glow: the frame shrunk and smoothly blown back up, screened over itself (tight + wide)
function bloom(source = oc) {
  const W = COLS * cell, H = ROWS * cell;
  for (const [cv, div, alpha] of [[glowA, 3, 0.42], [glowB, 9, 0.3]]) {
    const w = Math.max(1, Math.ceil(COLS / div)), h = Math.max(1, Math.ceil(ROWS / div));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = true; g.clearRect(0, 0, w, h); g.drawImage(source, 0, 0, w, h);
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = alpha * FX.glow; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cv, 0, 0, W, H); ctx.restore();
  }
}

// film grain: 8 pre-made noise tiles stepped at 24 fps; 216 steps per 9 s loop, so the grain loops too
const GRAIN_T = 160, grainPats = [];
for (let k = 0; k < 8; k++) {
  const tc = document.createElement('canvas'); tc.width = tc.height = GRAIN_T;
  const tg = tc.getContext('2d'), im = tg.createImageData(GRAIN_T, GRAIN_T);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = Math.random(), lift = v > 0.5;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = lift ? 255 : 0;
    im.data[i + 3] = Math.round(Math.abs(v - 0.5) * 2 * (lift ? 15 : 22));
  }
  tg.putImageData(im, 0, 0);
  grainPats.push(ctx.createPattern(tc, 'repeat'));
}
function grain(t) {
  const k = Math.floor(t / LOOP * 216) % 8, sc = Math.max(1, Math.round(cell / 5));
  ctx.save(); ctx.globalAlpha = FX.grain; ctx.scale(sc, sc); ctx.translate(-(k * 37) % GRAIN_T, -(k * 71) % GRAIN_T);
  ctx.fillStyle = grainPats[k]; ctx.fillRect(0, 0, view.width / sc + GRAIN_T, view.height / sc + GRAIN_T);
  ctx.restore();
}

/* ---------- ASCII: the pixel-art frame read back in 2×2 blocks and typed out as characters ---------- */
const RAMP = ' .,:;-=+*#%@';
function renderAscii(t) {
  renderPalette(t);                                       // fills `out` with the 12-colour frame
  const d = out.data, bs = cell * 2, cols = Math.floor(COLS / 2), rows = Math.floor(ROWS / 2);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, view.width, view.height);
  ctx.font = `bold ${Math.round(bs * 1.3)}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let current = '';
  for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
    let r = 0, g = 0, b = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const q = ((by * 2 + dy) * COLS + bx * 2 + dx) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2];
    }
    r /= 4; g /= 4; b /= 4;
    const red = r > g + 40;
    const lum = red ? Math.min(255, r * 1.25) : 0.3 * r + 0.59 * g + 0.11 * b;   // lambs type out dense
    const ch = RAMP[clamp(Math.floor((lum - 36) / 220 * RAMP.length), 0, RAMP.length - 1)];   // the darkest floor stays blank
    if (ch === ' ') continue;
    const col = red ? '#d64a48' : '#e6e6e6';
    if (col !== current) { ctx.fillStyle = col; current = col; }
    ctx.fillText(ch, bx * bs + bs / 2, by * bs + bs / 2);
  }
}

// the four looks, in the order they take turns
const LOOKS = [
  { name: 'ASCII', code: 'ASCII', draw: renderAscii, glowFromScreen: true },   // glow from the typed characters, not the hidden pixel frame
  { name: 'Mono W', code: 'MONO W', draw: t => { duo = 1; renderPixel(t); } },
  { name: 'Pixel', code: 'PIXEL', draw: renderPalette },
  { name: 'Mono R', code: 'MONO R', draw: t => { duo = 0; renderPixel(t); } },
];
// Auto: each look holds for a quarter of the 9-second loop, then dissolves into the next through a
// dither pattern; because the schedule is tied to the loop clock, a 9-second recording still loops seamlessly.
const SEG = LOOP / LOOKS.length, XFADE = 0.45;            // seconds per look, seconds of dissolve
// Random resolution: one pixel size per quarter of the loop, changing exactly when the style does.
// The four values are drawn once per visit and then repeat every loop.
const RAND_D = [];
{
  const steps = []; for (let d = 80; d <= 230; d += 10) steps.push(d);
  while (RAND_D.length < LOOKS.length) {
    const d = steps[Math.floor(Math.random() * steps.length)], prev = RAND_D[RAND_D.length - 1];
    if (prev === undefined || Math.abs(d - prev) >= 40) RAND_D.push(d);
  }
  if (Math.abs(RAND_D[0] - RAND_D[LOOKS.length - 1]) < 40) RAND_D[0] = RAND_D[0] > 150 ? 90 : 220;   // the wrap is a cut too
}
const grids = new Map();
function gridFor(seg) {
  const d = RAND_D[seg % LOOKS.length];
  let g = grids.get(d);
  if (g) return g;
  const c = Math.max(2, Math.round(view.height / d)), C = Math.ceil(view.width / c), Rw = Math.ceil(view.height / c);
  const gp = geom(c), fe = new Float32Array(C * Rw);
  for (let y = 0; y < Rw; y++) for (let x = 0; x < C; x++) fe[y * C + x] = lightAt(x + 0.5, y + 0.5, gp);
  const tile = document.createElement('canvas'), lh = Math.max(1, Math.round(c * 0.3));
  tile.width = 1; tile.height = c;
  const tg = tile.getContext('2d'); tg.fillStyle = 'rgba(0,0,0,0.42)'; tg.fillRect(0, c - lh, 1, lh);   // a dark gap under every pixel row
  g = { cell: c, COLS: C, ROWS: Rw, floorE: fe, scan: mainCtx.createPattern(tile, 'repeat') };
  grids.set(d, g);
  return g;
}
function applyGrid(g) {
  cell = g.cell; COLS = g.COLS; ROWS = g.ROWS; floorE = g.floorE; scan = g.scan;
  if (src.width !== COLS || src.height !== ROWS) { src.width = COLS; src.height = ROWS; }
}

const bufB = document.createElement('canvas'), mask = document.createElement('canvas');
function drawLooks(t) {
  const i = Math.floor(t / SEG) % LOOKS.length, A = LOOKS[i], B = LOOKS[(i + 1) % LOOKS.length];
  applyGrid(gridFor(i));
  A.draw(t);
  const p = (t - i * SEG - (SEG - XFADE)) / XFADE;        // 0..1 during the dissolve, otherwise outside
  if (p <= 0) return A.glowFromScreen ? view : oc;
  applyGrid(gridFor(i + 1));                               // the incoming look already has its own resolution
  if (bufB.width !== view.width || bufB.height !== view.height) { bufB.width = view.width; bufB.height = view.height; }
  const bctx = bufB.getContext('2d');
  ctx = bctx; bctx.globalCompositeOperation = 'source-over'; B.draw(t); ctx = mainCtx;
  // reveal the next look pixel by pixel in Bayer order, so the swap reads as a pixel dissolve
  if (mask.width !== COLS || mask.height !== ROWS) { mask.width = COLS; mask.height = ROWS; }
  const mg = mask.getContext('2d'), im = mg.createImageData(COLS, ROWS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (BAYER[((y & 3) << 2) | (x & 3)] + 0.5 < p) im.data[(y * COLS + x) * 4 + 3] = 255;
  }
  mg.putImageData(im, 0, 0);
  bctx.globalCompositeOperation = 'destination-in'; bctx.imageSmoothingEnabled = false;
  bctx.drawImage(mask, 0, 0, COLS * cell, ROWS * cell);
  bctx.globalCompositeOperation = 'source-over';
  mainCtx.drawImage(bufB, 0, 0);
  return view;
}

/* ---------- 크기와 재생 ---------- */
const box = view.parentElement;
let unit = 0;
function resize() {
  // 캔버스는 늘 121 x 119 단위의 정수배로 잡아 화면 픽셀과 맞춘다(주사선이 얼룩지지 않는다). 1배 화면에서는 2배로 그려 줄인다
  const w = box.clientWidth, k = Math.max(2, Math.min(3, Math.round(devicePixelRatio || 1)));
  const u = Math.max(2, Math.round(w * k / 121));
  view.style.width = 121 * u / k + 'px';
  if (u === unit) return;
  unit = u; view.width = 121 * u; view.height = 119 * u;
  grids.clear();
  applyGrid(gridFor(Math.floor(t / SEG)));
  buildFx();
  draw();
}
let t = 0, last = 0, raf = 0, seen = false;
function draw() {
  bloom(drawLooks(t)); paper();
  ctx.save();
  ctx.globalAlpha = FX.scan; ctx.fillStyle = scan; ctx.fillRect(0, 0, view.width, view.height);
  ctx.globalAlpha = FX.vig; ctx.drawImage(vgc, 0, 0);
  ctx.restore();
  grain(t);
}
function frame(now) {
  t = (t + clamp((now - last) / 1000, 0, 0.05)) % LOOP; last = now;
  draw();
  raf = requestAnimationFrame(frame);
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
function sync() {   // 화면에 보일 때만 돌린다
  const run = seen && !still.matches;
  if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
}
new ResizeObserver(resize).observe(box);
resize();
new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; sync(); }).observe(view);
still.addEventListener('change', sync);
}
