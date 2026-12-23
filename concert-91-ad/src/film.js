// Ролик «91». Каждый кадр — чистая функция номера кадра f. 1 доля = 14 кадров (128,57 BPM при 30 fps).
const W = 1080, H = 1920, B = 14, TOTAL = 560;
const INK = '#0c0709', RED = '#ff3a1c', DEEP = '#8f1409', CREAM = '#fff0d9';
const L = 120, R = 960, CX = 540; // важный текст держим в x 120–960, y 260–1560
let CONFIG = { date: '', city: '', venue: '', url: '' };

const out = document.getElementById('c').getContext('2d', { willReadFrequently: true });
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const main = mk(W, H), lay = mk(W, H), low = mk(270, 480), low2 = mk(270, 480);
let g = main;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const eo = (x, p = 3) => 1 - Math.pow(1 - clamp(x), p);
const back = x => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const hit = (b, k = 5) => Math.exp(-k * (b - Math.floor(b)));   // затухающий удар на каждую долю
const fill = c => { g.fillStyle = c; g.fillRect(-200, -200, W + 400, H + 400); };

// ---------- шрифт ----------
const mcache = {};
function metrics(s) {
  if (mcache[s]) return mcache[s];
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = '900 200px Sofia'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const m = g.measureText(s), cap = g.measureText('Н').actualBoundingBoxAscent;
  g.restore();
  return mcache[s] = { l: -m.actualBoundingBoxLeft, w: m.actualBoundingBoxRight + m.actualBoundingBoxLeft, cap, adv: m.width };
}
// вписать строку в прямоугольник по высоте прописных
function box(s, x, y, w, h, color, stroke) {
  const m = metrics(s);
  g.save(); g.translate(x, y + h); g.scale(w / m.w, h / m.cap); g.translate(-m.l, 0);
  g.font = '900 200px Sofia'; g.textBaseline = 'alphabetic';
  if (stroke) { g.strokeStyle = color; g.lineWidth = stroke; g.strokeText(s, 0, 0); } else { g.fillStyle = color; g.fillText(s, 0, 0); }
  g.restore();
}
// строка заданной высоты, ужимается по ширине
function line(s, cx, y, h, maxW, color, stretch = 1) {
  const m = metrics(s), w = Math.min(maxW, m.w * h / m.cap * stretch);
  box(s, cx - w / 2, y, w, h, color); return w;
}

// ---------- собственные цифры 91: 730 x 1000, толщина 150 ----------
const nine = new Path2D('M345 425 A135 135 0 0 1 210 560 A135 135 0 0 1 75 425 V210 A135 135 0 0 1 210 75 A135 135 0 0 1 345 210 V790 A135 135 0 0 1 210 925 A135 135 0 0 1 75 790 V745');
const one = new Path2D('M500 222 L655 78 V1000');
function digits(c, w, which = 3, cap = 'butt') {
  g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = cap;
  if (which & 1) g.stroke(nine); if (which & 2) g.stroke(one);
}
function place(cx, cy, h, fn, sx = 1) { g.save(); g.translate(cx, cy); g.scale(h / 1000 * sx, h / 1000); g.translate(-365, -500); fn(); g.restore(); }
// расходящиеся контуры
function echoes(phase, n, step, a, b) {
  const p = (phase % 2 + 2) % 2;
  for (let i = n; i >= 0; i--) digits(i % 2 ? a : b, 150 + 2 * step * (i + p), 3, 'round');
}
// цифры из световых трубок
function tubes(c1, c2, glow, cx, cy, h) {
  const keep = g; g = lay; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  place(cx, cy, h, () => {
    digits(c1, 150); g.globalCompositeOperation = 'destination-out'; digits('#000', 116);
    g.globalCompositeOperation = 'source-over'; digits(c2, 78); g.globalCompositeOperation = 'destination-out'; digits('#000', 40);
    g.globalCompositeOperation = 'source-over'; digits(c1, 14);
  });
  g = keep;
  if (glow > 0) { low2.globalCompositeOperation = 'copy'; low2.filter = 'blur(9px)'; low2.drawImage(lay.canvas, 0, 0, 270, 480); low2.filter = 'none';
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, glow); g.imageSmoothingQuality = 'high'; g.drawImage(low2.canvas, 0, 0, W, H); g.restore(); }
  g.drawImage(lay.canvas, 0, 0);
}

// ---------- свет ----------
// beams: [x, y, угол от вертикали, полуширина, яркость, цвет rgb]
function beams(list) {
  const q = low; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, 270, 480);
  q.globalCompositeOperation = 'lighter'; q.setTransform(.25, 0, 0, .25, 0, 0);
  for (const [x, y, a, hw, I, c] of list) {
    if (I <= .01) continue;
    q.save(); q.translate(x, y); q.rotate(a);
    for (const [k, o] of [[1, .28], [.6, .3], [.25, .42]]) {
      const gr = q.createLinearGradient(0, 0, 0, 2100);
      gr.addColorStop(0, `rgba(${c},${o * I})`); gr.addColorStop(.35, `rgba(${c},${o * I * .5})`); gr.addColorStop(1, `rgba(${c},0)`);
      q.fillStyle = gr; q.beginPath(); q.moveTo(-10 * k, 0); q.lineTo(10 * k, 0); q.lineTo(hw * k, 2100); q.lineTo(-hw * k, 2100); q.fill();
    }
    const s = q.createRadialGradient(0, 0, 0, 0, 0, 130); s.addColorStop(0, `rgba(${c},${I})`); s.addColorStop(1, `rgba(${c},0)`);
    q.fillStyle = s; q.fillRect(-130, -130, 260, 260); q.restore();
  }
  low2.globalCompositeOperation = 'copy'; low2.filter = 'blur(3px)'; low2.drawImage(low.canvas, 0, 0); low2.filter = 'none';
  g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high'; g.drawImage(low2.canvas, 0, 0, W, H); g.restore();
}
const cR = '255,58,28', cC = '255,226,190';
function glow(x, y, r, c, a) {
  const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(.5, `rgba(${c},${a * .35})`); q.addColorStop(1, `rgba(${c},0)`);
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(-200, -200, W + 400, H + 400); g.restore();
}
function bloom(a, r = 10) {
  low.setTransform(1, 0, 0, 1, 0, 0); low.globalCompositeOperation = 'copy'; low.filter = `blur(${r}px)`; low.drawImage(main.canvas, 0, 0, 270, 480); low.filter = 'none';
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.imageSmoothingQuality = 'high'; g.drawImage(low.canvas, 0, 0, W, H); g.restore();
}

// ---------- толпа: анонимные силуэты ----------
function person(x, y, s, seed, b, c, up) {
  const j = Math.abs(Math.sin((b + hash(seed) * .12) * Math.PI)) * 46 * up, sway = Math.sin(b * Math.PI / 2 + seed) * .06;
  g.save(); g.translate(x, y - j * s); g.scale(s, s); g.rotate(sway); g.fillStyle = g.strokeStyle = c; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.ellipse(0, -150, 47, 60, 0, 0, 7); g.fill();
  const hair = Math.floor(hash(seed + 3) * 4);
  if (hair === 0) { g.beginPath(); g.ellipse(0, -160, 56, 58, 0, Math.PI, 0); g.lineTo(60, -70); g.lineTo(-60, -70); g.fill(); }
  if (hair === 1) { g.beginPath(); g.ellipse(0, -222, 24, 22, 0, 0, 7); g.fill(); }
  if (hair === 2) { g.beginPath(); g.ellipse(0, -168, 53, 48, 0, Math.PI, 0); g.fill(); g.fillRect(0, -178, 78, 11); }
  g.beginPath(); g.moveTo(-24, -120); g.lineTo(-26, -78); g.quadraticCurveTo(-108, -62, -118, 10); g.lineTo(-185, 190); g.lineTo(-185, 700); g.lineTo(185, 700); g.lineTo(185, 190); g.lineTo(118, 10); g.quadraticCurveTo(108, -62, 26, -78); g.lineTo(24, -120); g.fill();
  const mode = Math.floor(hash(seed + 9) * 5);
  const arm = (d, bend, len) => {
    const sx = d * 92, sy = -28, ex = sx + d * (48 + bend * 34), ey = sy - 118 * up + 60 * (1 - up), wv = Math.sin(b * Math.PI + seed * 2 + d) * 26;
    const hx = ex - d * (10 + bend * 40) + wv, hy = ey - len * up + 90 * (1 - up);
    g.lineWidth = 50; g.beginPath(); g.moveTo(sx, sy + 12); g.lineTo(ex, ey); g.stroke();
    g.lineWidth = 36; g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
    g.beginPath(); g.ellipse(hx, hy - 16, 23, 29, 0, 0, 7); g.fill();
    if (hash(seed + d * 5) > .45) { g.lineWidth = 12; for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(hx + i * 8, hy - 26); g.lineTo(hx + i * 15, hy - 66 + Math.abs(i) * 7); g.stroke(); } }
  };
  if (mode !== 4) arm(1, hash(seed + 1), 130); if (mode < 3) arm(-1, hash(seed + 2), 125);
  g.restore();
}
function crowd(b, base, up, back = DEEP, front = INK) {
  for (const [n, s, dy, c, o] of [[9, .62, 0, back, 0], [7, .85, 130, '#3b0a08', 40], [5, 1.18, 330, front, 80]])
    for (let i = -1; i <= n; i++) person((i + .5 + (hash(i * 7 + o) - .5) * .5) * W / n, base + dy + hash(i + o) * 50, s * (.92 + hash(i * 3 + o) * .16), i * 13 + o + 5, b, c, up);
  g.fillStyle = front; g.fillRect(-100, base + 520, W + 200, H);
}
function confetti(b, t, seed0) {
  for (let i = 0; i < 90; i++) {
    const h = k => hash(i * 9 + k + seed0), vy = 260 + h(1) * 330;
    const x = h(2) * 1200 - 60 + Math.sin(t * 2 + i) * 50, y = -120 - h(3) * 900 + t * vy * 1.6 + 400 * eo(t * 1.2);
    g.save(); g.translate(x, y); g.rotate(h(4) * 6 + t * (h(5) - .5) * 9); g.scale(1, Math.cos(t * 7 * (.4 + h(6)) + i)); g.fillStyle = i % 3 ? CREAM : RED; const s = 11 + h(7) * 15; g.fillRect(-s / 2, -s, s, s * 2); g.restore();
  }
}
function shake(b0, b, amt) { const k = Math.exp(-2.6 * (b - b0)) * amt; g.translate(Math.sin(b * 41) * k, Math.cos(b * 53) * k); }
function eto(b0, b, c) { const k = eo((b - b0) * 5); g.save(); g.beginPath(); g.rect(0, 250, W, 172); g.clip(); box('ЭТО', L, lerp(430, 262, k), 270, 150, c); g.restore(); }

// ---------- сцены (b — номер доли) ----------
function hook(b) {
  fill(INK);
  glow(CX, 900, 1050, cR, .32 + .4 * hit(b, 3.5));
  // эквалайзер позади
  for (let i = 0; i < 27; i++) { const v = .25 + .75 * Math.abs(Math.sin(i * 1.7 + b * 1.9) * Math.sin(i * .63 - b * 1.3)); const h = v * (300 + 900 * hit(b, 3)) * .9;
    g.fillStyle = 'rgba(255,58,28,.34)'; g.fillRect(i * 40 + 6, 900 - h / 2, 28, h); }
  // буквы работают как полосы эквалайзера
  const s = 'СЛЫШИШЬ?', arr = [...s], ms = arr.map(metrics), gap = 15, sum = ms.reduce((a, m) => a + m.w, 0), k = (R - L - gap * 7) / sum;
  let x = L; const z = 1 + .02 * b;
  g.save(); g.translate(CX, 900); g.scale(z, z); g.translate(-CX, -900);
  arr.forEach((ch, i) => {
    const w = ms[i].w * k, e = Math.abs(Math.sin(i * 2.1 + Math.floor(b) * 1.7 + 1)), h = 400 + 90 * Math.sin(b * 2.2 + i * .9) + (240 + 440 * e) * hit(b, 3.2);
    box(ch, x, 900 - h / 2, w, h, CREAM); x += w + gap;
  });
  g.restore(); bloom(.2);
}
function bass(b) {
  const k = hit(b, 5), p = (b - 4) * 1.5; fill(RED); g.save(); shake(4, b, 26);
  for (let i = 9; i >= 0; i--) { g.fillStyle = i % 2 ? RED : '#d3240c'; g.beginPath(); g.arc(CX, 1000, (i + (p % 2)) * 135 + 40 * k, 0, 7); g.fill(); }
  eto(4, b, INK);
  const inn = eo((b - 4) * 4.5, 4), h = (900 - 230 * k * (b >= 5 ? 1 : .35)) * inn, w = (R - L) + 70 * k;
  box('БАС', CX - w / 2, 1420 - h, w, h, INK); g.restore();
}
function light(b) {
  fill(INK); const q = b - 6, lit = Math.floor(q * 4) + 1, ls = [];
  for (let i = 0; i < 8; i++) { const o = [3, 4, 1, 6, 2, 5, 0, 7][i]; ls.push([70 + o * 134, -30, (o - 3.5) * -.09 + Math.sin(b * 1.4 + o) * .2, 170, i < lit ? .75 + .5 * Math.exp(-6 * (q - i / 4)) : 0, i % 3 ? cR : cC]); }
  beams(ls); eto(6, b, CREAM);
  const arr = [...'СВЕТ'], ms = arr.map(metrics), gap = 16, k = (R - L - gap * 3) / ms.reduce((a, m) => a + m.w, 0); let x = L;
  arr.forEach((ch, i) => { const w = ms[i].w * k, on = clamp((q - i * .13) * 14); if (on > 0) { const fl = Math.exp(-5 * (q - i * .13)); box(ch, x, 520, w, 900, on < 1 ? RED : CREAM); if (fl > .05) glow(x + w / 2, 970, 420, cC, .4 * fl); } else box(ch, x, 520, w, 900, '#3a0f0a'); x += w + gap; });
  bloom(.2);
}
function hall(b) {
  const q = b - 8; fill(INK); glow(CX, 1250, 1250, cR, .95);
  beams([0, 1, 2, 3].map(i => [i * 360, 1350, Math.PI + (i - 1.5) * .28 + Math.sin(b * 1.6 + i) * .12, 150, .55, cR]));
  g.save(); shake(8, b, 20); eto(8, b, CREAM); const k = eo(q * 5, 4); box('ЗАЛ', L, 510 + (1 - k) * 260, R - L, 760, CREAM);
  crowd(b, 1440 + 700 * (1 - eo(q * 3.2)), eo(q * 2 - .15)); g.restore();
}
function build(b) { // три слова подряд, строка за строкой
  const q = b - 10; fill(INK); glow(CX, 960, 900, cR, .25 + .3 * q); const n = Math.min(3, Math.floor(q * 3 + .001) + 1), z = 1 + q * .1;
  g.save(); g.translate(CX, 910); g.scale(z, z); g.translate(-CX, -910);
  ['БАС', 'СВЕТ', 'ЗАЛ'].slice(0, n).forEach((s, i) => { const k = eo((q * 3 - i) * 3); box(s, L + 40, 330 + i * 400, R - L - 80, 360 * k, i === n - 1 ? RED : CREAM); });
  g.restore();
}
function breath(b) { // тишина перед дропом
  const q = b - 11; fill('#050304'); const w = lerp(520, 300, eo(q, 2)), h = lerp(230, 140, eo(q, 2));
  box('ЭТО', CX - w / 2, 910 - h / 2, w, h, CREAM);
  g.fillStyle = RED; const u = lerp(620, 0, q * q); g.fillRect(CX - u / 2, 1060, u, 10);
}
function drop(b) {
  const q = b - 12;
  if (q < 2.0) { // удар: расходящиеся контуры на красном
    fill(RED); g.save(); shake(12, b, 46); const s = lerp(3.4, 1, eo(q * 3.2, 4)) * (1 + .05 * hit(b, 5));
    place(CX, 910, 1120 * s, () => { echoes(q * 1.0, 9, 62, '#d3240c', RED); digits(INK, 176); digits(CREAM, 150); }); g.restore();
    if (q < .3) { g.fillStyle = `rgba(255,240,217,${.85 * (1 - q / .3)})`; g.fillRect(0, 0, W, H); }
  } else if (q < 4) { // световые трубки
    const r = q - 2; fill(INK); glow(CX, 900, 1000, cR, .28 + .3 * hit(b, 4));
    beams([...Array(8)].map((_, i) => [i < 4 ? -20 : W + 20, 120 + (i % 4) * 480, (i < 4 ? -1 : 1) * (1.05 + .4 * Math.sin(b * 2.2 + i)), 130, .5 + .5 * hit(b + (i % 2) * .5, 4), i % 2 ? cR : cC]));
    const z = 1 + .04 * r; tubes(CREAM, RED, .8 + .7 * hit(b, 4), CX, 910, 1120 * z * (1 + .03 * hit(b, 6)));
  } else if (q < 6) { // крупные планы цифр
    const n = q < 5 ? 1 : 2, r = q % 1, z = 2.05 - .12 * eo(r, 2); fill(n === 1 ? CREAM : RED); g.save(); shake(12 + Math.floor(q), b, 24);
    const col = n === 1 ? RED : INK, ox = n === 1 ? 365 - 210 : 365 - 600;
    place(CX + ox * z * 1.12 * 1.0, 930 + (n === 1 ? 40 : -40) * (1 - eo(r, 3)), 1120 * z * .78, () => { digits(col, 150, n); digits(n === 1 ? CREAM : RED, 26 + 34 * hit(b, 4), n); }, 1.28); g.restore();
  } else { // лента из 91
    const r = q - 6; fill(INK); g.save(); g.translate(CX, 960); g.rotate(-.09); const z = lerp(1.5, 1, eo(r * 1.6, 4)); g.scale(z, z); g.translate(-CX, -960);
    for (let row = -1; row < 5; row++) { const dir = row % 2 ? 1 : -1, sh = dir * (eo(r % 1, 3) + Math.floor(r)) * 200;
      for (let i = -2; i < 5; i++) place(i * 400 + 150 + sh + (row % 2 ? 200 : 0), 180 + row * 480 - 60, 420, () => digits(row === 1 ? CREAM : row % 2 ? RED : DEEP, 150)); }
    g.restore();
  }
}
function concert(b) { // «КОНЦЕРТ»: строки сжимаются и раскрываются на каждую долю
  const q = b - 20; fill(INK); g.save(); shake(20, b, 20); const n = 5, foc = [2, 0, 4, 2], i0 = Math.min(3, Math.floor(q)), k = eo((q - i0) * 2.6, 4), top = 280, tot = 1260, gap = 34;
  const wgt = (f, i) => i === f ? 7 : Math.max(1, 2 - Math.abs(i - f) * .35), a = i0 ? foc[i0 - 1] : -9, c = foc[i0]; const ws = [...Array(n)].map((_, i) => lerp(a < 0 ? 1.4 : wgt(a, i), wgt(c, i), k)); const sum = ws.reduce((x, y) => x + y);
  let y = top; ws.forEach((w, i) => { const h = w / sum * (tot - gap * 4), on = i === c, off = i0 || on ? 0 : (1 - eo(q * 3 - i * .15, 4)) * (i % 2 ? 1300 : -1300);
    g.save(); g.beginPath(); g.rect(-400, y - 12, W + 800, h + 12 + 24); g.clip(); // хвост «Ц» не заходит на строку ниже
    box('КОНЦЕРТ', L + off, y, R - L, h, on ? CREAM : RED); g.restore(); y += h + gap; });
  g.restore();
}
function stage(b) {
  const q = b - 24, z = 1 + .035 * q; fill(INK); g.save(); g.translate(CX, 960); g.scale(z, z); g.translate(-CX, -960); shake(24, b, 22);
  glow(CX, 950, 1100, cR, .5 + .3 * hit(b, 4));
  beams([...Array(7)].map((_, i) => [60 + i * 160, 60, (i - 3) * -.1 + Math.sin(b * 1.5 + i * 1.1) * .32, 150, .5 + .45 * hit(b + (i % 2) * .5, 4), i % 2 ? cC : cR]));
  g.fillStyle = '#1b0c0c'; g.fillRect(-100, 40, W + 200, 16); g.fillRect(-100, 100, W + 200, 12); for (let i = 0; i < 22; i++) { g.save(); g.translate(i * 60 - 60, 48); g.rotate(i % 2 ? .75 : -.75); g.fillRect(-4, 0, 8, 80); g.restore(); }
  tubes(CREAM, RED, .6 + .7 * hit(b, 4), CX, 875, 700);
  confetti(b, q * B / 30, 1);
  const k = eo(q * 4, 4); box('УВИДИМСЯ В ЗАЛЕ', L + 20, 338 - 190 * (1 - k), R - L - 40, 138, CREAM);
  crowd(b, 1400 + 300 * (1 - eo(q * 3)), 1); g.restore(); bloom(.18);
}

// ---------- финал: билет ----------
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function ticketShape(x, y, w, h, perf, r = 34) {
  g.beginPath(); g.roundRect(x, y, w, h, 30); g.fill();
  g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, perf, r, 0, 7); g.fill(); g.beginPath(); g.arc(x + w, perf, r, 0, 7); g.fill();
  for (let i = x + r + 22; i < x + w - r - 20; i += 30) { g.beginPath(); g.roundRect(i, perf - 4, 16, 8, 4); g.fill(); } g.restore();
}
function ticketArt() { // рисуется в отдельный слой, без поворота
  const c = CONFIG, up = s => String(s || '').trim().toUpperCase(), info = [[up(c.date), up(c.city)].filter(Boolean).join('  •  '), up(c.venue)].filter(Boolean);
  const x = 170, y = 290, w = 740, h = 980, perf = 1090; g.fillStyle = CREAM; ticketShape(x, y, w, h, perf);
  box('БИЛЕТ НА КОНЦЕРТ', x + 50, y + 48, w - 100, 92, INK);
  const y0 = y + 178, y1 = perf - 50 - info.length * 92 - (info.length ? 8 : 0), dh = y1 - y0;
  g.save(); g.beginPath(); g.rect(x + 50, y0, w - 100, dh); g.clip(); g.fillStyle = RED; g.fillRect(x + 50, y0, w - 100, dh);
  place(CX, y0 + dh / 2, dh * .8, () => { echoes(0, 9, 48, '#e42c10', RED); digits(INK, 150); }, info.length ? 1.12 : 1.12); g.restore();
  info.forEach((s, i) => line(s, CX, y1 + 32 + i * 92, 64, w - 110, INK));
  // «штрихкод» — эквалайзер
  for (let i = 0, px = x + 50; px < x + w - 54; i++) { const bw = 5 + Math.floor(hash(i + 2) * 4) * 4, bh = 40 + 68 * Math.abs(Math.sin(i * .55) * Math.cos(i * .21)); const ww = Math.min(bw, x + w - 50 - px); g.fillStyle = INK; g.fillRect(px, 1180 - bh / 2 + 4, ww, bh); px += bw + 8; }
}
const tk = mk(W, H); let tkKey = '';
function final(b) {
  const q = b - 28; fill(INK); const calm = 1 - .45 * clamp((q - 4) / 4), url = String(CONFIG.url || '').trim();
  glow(CX, 850, 1100, cR, (.42 + .14 * hit(b, 3) * (q < 8 ? 1 : 0)) );
  beams([...Array(6)].map((_, i) => [90 + i * 180, -20, (i - 2.5) * -.13 + Math.sin(b * .55 + i * 1.3) * .2, 160, .5 * calm, i % 2 ? cC : cR]));
  crowd(q < 8 ? b : 36 + (b - 36) * .25, 1700, .85, '#5e0f09');
  const key = JSON.stringify(CONFIG); if (key !== tkKey) { const kp = g; g = tk; g.clearRect(0, 0, W, H); ticketArt(); g = kp; tkKey = key; }
  // билет влетает и встаёт на место
  const inn = back(q * 1.35), rot = lerp(.5, -.035, inn) + Math.sin(b * .5) * .004, sc = lerp(1.9, 1, eo(q * 1.5, 3)), dy = lerp(1500, 0, eo(q * 1.6, 4)) + Math.sin(b * .6) * 4;
  g.save(); g.translate(CX, 780 + dy); g.rotate(rot); g.scale(sc, sc);
  g.save(); g.globalAlpha = .5; g.translate(16, 26); g.filter = 'brightness(0)'; g.drawImage(tk.canvas, -CX, -780); g.restore();
  g.drawImage(tk.canvas, -CX, -780); g.restore();
  // призыв
  const c = q - 2; if (c > 0) { const k = lerp(1.7, 1, eo(c * 3.2, 4)) * (1 + (q < 8 ? .025 * hit(b, 6) : 0)), y = 1340, h = url ? 146 : 190;
    g.save(); g.translate(CX, y + h / 2); g.scale(k, k); g.globalAlpha = clamp(c * 6); g.fillStyle = RED; rr(-390, -h / 2, 780, h, 26); g.fill(); const th = h * .6; box('КУПИ БИЛЕТ', -330, -th / 2, 660, th, INK); g.restore();
    if (url) { const a = eo((c - .5) * 3); g.save(); g.globalAlpha = a; g.fillStyle = INK; rr(150, 1502, 780, 78, 20); g.fill(); line(url, CX, 1518, 46, 720, CREAM, 1.1); g.restore(); } }
  if (q < .25) { g.fillStyle = `rgba(255,240,217,${.6 * (1 - q / .25)})`; g.fillRect(0, 0, W, H); }
}

function scene(f) {
  const b = f / B; g = main; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  (b < 4 ? hook : b < 6 ? bass : b < 8 ? light : b < 10 ? hall : b < 11 ? build : b < 12 ? breath : b < 20 ? drop : b < 24 ? concert : b < 28 ? stage : final)(b);
}
const grain = mk(256, 256); { const d = grain.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = hash(i * .731) * 255; d.data.set([v, v, v, 255], i * 4); } grain.putImageData(d, 0, 0); }
function drawFrame(f, subs = 12) { // усреднение подкадров = смаз движения
  for (let i = 0; i < subs; i++) { scene(f + i / subs * .5); out.globalAlpha = 1 / (i + 1); out.drawImage(main.canvas, 0, 0); }
  out.save(); out.globalAlpha = .07; out.globalCompositeOperation = 'overlay'; out.translate(-hash(f) * 256, -hash(f + 9) * 256); out.fillStyle = out.createPattern(grain.canvas, 'repeat'); out.fillRect(0, 0, W + 256, H + 256); out.restore(); out.globalAlpha = 1;
}
async function init(cfg) { Object.assign(CONFIG, cfg || {}); await document.fonts.load('900 200px Sofia', 'НЫ91A'); await document.fonts.load('900 200px Sofia', 'Abc'); if (!document.fonts.check('900 200px Sofia', 'Ж')) throw new Error('font'); }
