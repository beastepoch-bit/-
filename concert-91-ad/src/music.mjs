// Оригинальный трек, синтез в коде. 128,57 BPM (доля = 14 кадров), фа минор, 40 долей.
// Идея: музыка «за стеной» (фильтр закрыт) -> фильтр открывается -> тишина -> дроп на 12-й доле.
import fs from 'fs';
const SR = 48000, BT = 14 / 30, N = Math.round(40 * BT * SR), TAU = Math.PI * 2;
const bus = () => [new Float32Array(N), new Float32Array(N)];
const at = b => Math.round(b * BT * SR), mtof = m => 440 * 2 ** ((m - 69) / 12);
let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647) * 2 - 1;
const drums = bus(), music = bus(), fx = bus(), send = bus(), side = new Float32Array(N).fill(1);
const add = (d, i, l, r = l) => { if (i >= 0 && i < N) { d[0][i] += l; d[1][i] += r; } };
class SVF { constructor() { this.a = 0; this.b = 0; } run(x, fc, q = .8) { const g = Math.tan(Math.PI * Math.min(fc, 20000) / SR), k = 1 / q, a1 = 1 / (1 + g * (g + k)), v3 = x - this.b, v1 = a1 * this.a + g * a1 * v3, v2 = this.b + g * v1; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.bp = v1; this.hp = x - k * v1 - v2; return v2; } }

function kick(b, v = 1) { const s = at(b); let p = 0; for (let i = 0; i < .36 * SR; i++) { const t = i / SR, f = 47 + 170 * Math.exp(-t * 38); p += TAU * f / SR; add(drums, s + i, v * (Math.tanh(1.8 * Math.sin(p)) * Math.exp(-t * 8) * .85 + rnd() * .25 * Math.exp(-t * 400)) * Math.min(1, (.36 * SR - i) / 800)); }
  for (let i = 0; i < BT * SR; i++) if (s + i < N) side[s + i] = Math.min(side[s + i], 1 - .78 * v * Math.max(0, 1 - i / (BT * SR * .75)) ** 1.4); }
function clap(b, v = 1) { const s = at(b), f = new SVF(), h = new SVF(); for (let i = 0; i < .24 * SR; i++) { const t = i / SR, e = Math.exp(-t * 20) + [0, .011, .022].reduce((a, d) => a + (t >= d ? Math.exp(-(t - d) * 260) : 0), 0); f.run(rnd(), 1700, 1.1); h.run(f.bp, 500); const x = h.hp * e * v * .42; add(drums, s + i, x, x * .92); add(send, s + i, x * .3, x * .3); } }
function hat(b, v = 1, d = 60) { const s = at(b), f = new SVF(); for (let i = 0; i < .16 * SR; i++) { f.run(rnd(), 8200); const x = f.hp * Math.exp(-i / SR * d) * v * .17; add(drums, s + i, x * .8, x); } }
function saw(ph, dt) { let y = 2 * ph - 1; if (ph < dt) { const t = ph / dt; y -= t + t - t * t - 1; } else if (ph > 1 - dt) { const t = (ph - 1) / dt; y -= t * t + t + t + 1; } return y; }
function voice(dest, b, len, m, v, { det = [0], fc = 6000, env = 0, q = .8, a = .004, r = .06, wet = .25, dec = 0, oct = 0 } = {}) {
  const s = at(b), n = Math.round(len * BT * SR), rel = r * SR, ph = det.map(() => (rnd() + 1) / 2), fl = new SVF(), fr = new SVF(), o = det.map(d => mtof(m + d / 100) / SR); let sp = 0;
  for (let i = 0; i < n + rel; i++) { const t = i / SR; let l = 0, rr = 0; det.forEach((d, j) => { ph[j] = (ph[j] + o[j]) % 1; const x = saw(ph[j], o[j]), pan = det.length > 1 ? j / (det.length - 1) : .5; l += x * (1 - pan * .8); rr += x * (.2 + pan * .8); });
    sp += TAU * mtof(m) / SR; const e = Math.min(1, t / a) * (i > n ? 1 - (i - n) / rel : 1) * (dec ? Math.exp(-t * dec) : 1), c = fc + env * Math.exp(-t * 14), k = v * e / Math.sqrt(det.length);
    l = (fl.run(l, c, q) + oct * Math.sin(sp)) * k; rr = (fr.run(rr, c, q) + oct * Math.sin(sp)) * k; add(dest, s + i, l, rr); if (wet) add(send, s + i, l * wet, rr * wet); } }
const SUP = [-19, -11, -4, 0, 5, 12, 20];
function noise(b, len, v, f0, f1, shape, mode = 'bp', wet = .2) { const s = at(b), n = at(len), f = new SVF(), h = new SVF(); for (let i = 0; i < n; i++) { const x = i / n, c = f0 * (f1 / f0) ** x; const a = f.run(rnd(), c, 1.2), l = mode === 'lp' ? a : f.bp; const c2 = h.run(rnd(), c * 1.07, 1.2), r = mode === 'lp' ? c2 : h.bp; const e = shape(x) * v; add(fx, s + i, l * e, r * e); add(send, s + i, l * e * wet, r * e * wet); } }
function boom(b, v = 1) { const s = at(b); let p = 0; for (let i = 0; i < 1.5 * SR; i++) { const t = i / SR; p += TAU * (36 + 60 * Math.exp(-t * 9)) / SR; add(fx, s + i, Math.sin(p) * Math.exp(-t * 3) * v * .6); } noise(b, 2.6, v * .55, 9000, 500, x => (1 - x) ** 3, 'lp', .5); }
// гул зала: шум через «гласные» полосы с медленной модуляцией
function cheer(b, len, v, shape) { const s = at(b), n = at(len), F = [[620, 3], [1150, 4], [2500, 3]].map(([f, q]) => [new SVF(), new SVF(), f, q]); for (let i = 0; i < n; i++) { const t = i / SR, e = shape(i / n) * v * (1 + .25 * Math.sin(t * 9.1) * Math.sin(t * 5.3)); let l = 0, r = 0; for (const [a, c, f, q] of F) { const w = 1 + .06 * Math.sin(t * 3.7 + f); a.run(rnd(), f * w, q); c.run(rnd(), f / w, q); l += a.bp; r += c.bp; } add(fx, s + i, l * e * .5, r * e * .5); add(send, s + i, l * e * .15, r * e * .15); } }

// --- гармония: Fm Db Ab Eb | Db Eb | Fm
const CH = [[41, [60, 65, 68, 72]], [37, [61, 65, 68, 73]], [44, [60, 63, 68, 72]], [39, [58, 63, 67, 70]], [37, [61, 65, 68, 73]], [39, [58, 63, 67, 75]]];
const LEAD = [[72, 0, 77, 80, 0, 79, 77, 0, 72, 0, 77, 80, 0, 84, 82, 80], [73, 0, 77, 80, 0, 79, 77, 0, 80, 0, 82, 80, 0, 77, 75, 77]];
const LD2 = [[72, 0, 75, 80, 0, 79, 75, 0, 72, 0, 75, 80, 0, 84, 82, 80], [82, 0, 79, 75, 0, 79, 82, 0, 84, 0, 82, 79, 82, 84, 86, 87]];
const riff = (b, bar, o) => { const [root] = CH[bar]; for (let i = 0; i < 16; i++) { if (i % 4 === 0) continue; voice(music, b + i / 4, .2, root + (i % 8 === 7 ? 12 : 0), .30 * o, { det: [-8, 0, 8], fc: 260, env: 2600, q: 1.6, wet: 0, oct: .9 }); } };

// интро: тот же груф, но «за стеной»
const pre = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
pre.forEach(b => { kick(b, b === 0 ? 1 : .9); });
[0, 4].forEach((b, i) => riff(b, i, .95)); for (let i = 0; i < 8; i++) if (i % 4) voice(music, 8 + i / 4, .2, 44, .3, { det: [-8, 0, 8], fc: 260, env: 2600, q: 1.6, wet: 0, oct: .9 });
const stab = (b, bar, v, len = .3) => CH[bar][1].forEach(m => voice(music, b, len, m, .13 * v, { det: SUP, fc: 1500, env: 6500, wet: .4 }));
[0, .75, 1.5, 2, 2.75, 3.5].forEach(b => stab(b, 0, 1)); [4, 4.75, 5.5].forEach(b => stab(b, 1, 1));
for (let i = 0; i < 16; i++) { const m = [77, 80, 84, 89, 84, 80, 85, 89][i % 8]; voice(music, 6 + i / 4, .18, m + 0, .10 + i * .006, { det: [-6, 6], fc: 2500, env: 5000, dec: 9, wet: .6 }); }
[6, 6.75, 7.5].forEach(b => stab(b, 1, 1)); [8, 8.75, 9.5].forEach(b => stab(b, 2, 1.1));
[1, 3, 5, 7, 9].forEach(b => clap(b, .8)); for (let i = 8; i < 20; i++) hat(i / 2, i % 2 ? 1 : .5);
const swell = pre.length;
for (let i = 0; i < 12; i++) clap(10 + i / 12, .3 + i * .055); [10, 10.333, 10.667].forEach((b, i) => { kick(b, 1); [60 + i * 3, 65 + i * 3, 72 + i * 3].forEach(m => voice(music, b, .28, m, .17, { det: SUP, fc: 7000, wet: .4 })); });
noise(8, 3, .42, 500, 9000, x => x ** 2.2);
cheer(8, 3.1, .85, x => Math.min(1, x * 5) * (x > .97 ? (1 - x) / .03 : 1));
noise(11.25, .74, .5, 1200, 7000, x => x ** 3); // обратный «всос» перед дропом
[4, 6, 8].forEach(b => noise(b - .22, .22, .4, 1500, 6000, x => x * x)); boom(0, .55); boom(4, .5); boom(8, .4);

// дроп и дальше
boom(12, 1.25); cheer(12, 6, .55, x => Math.min(1, x * 12) * (1 - x) ** 1.2); boom(20, .8); boom(28, 1);
for (let b = 12; b < 36; b++) { if (b === 27) { kick(27); kick(27.5, .8); } else kick(b); if (b % 2) clap(b); hat(b + .5, 1.3, 28); for (const o of [.25, .75]) hat(b + o, .55); if (b < 28) hat(b, .4); }
for (let i = 0; i < 6; i++) clap(27 + i / 6 + .02, .3 + i * .08); noise(26, 2, .32, 700, 9000, x => x ** 2); noise(18, 2, .22, 700, 8000, x => x ** 2);
for (let bar = 0; bar < 6; bar++) { const b = 12 + bar * 4, [, ch] = CH[bar]; riff(b, bar, 1);
  [[0, .7], [.75, .6], [1.5, .45], [2, .7], [2.75, .6], [3.5, .45]].forEach(([o, l]) => ch.forEach(m => voice(music, b + o, l, m, .145, { det: SUP, fc: 4200, env: 6000, wet: .3 })));
  const ld = [LEAD[0], LEAD[1], LD2[0], LD2[1], LEAD[1], LD2[1]][bar]; ld.forEach((m, i) => { if (m) { voice(music, b + i / 4, .22, m, .16, { det: [-7, 0, 7], fc: 3800, env: 5000, wet: .45 }); if (bar > 1) voice(music, b + i / 4, .2, m + 12, .06, { det: [-9, 9], fc: 6000, wet: .5 }); } }); }
cheer(24, 5, .5, x => Math.sin(Math.PI * x));
// финальный аккорд
kick(36); boom(36, 1); clap(36); [53, 60, 65, 68, 72, 77].forEach(m => voice(music, 36, 1.6, m, .17, { det: SUP, fc: 2500, env: 7000, dec: 1.3, r: .9, wet: .6 })); voice(music, 36, 1.8, 29, .4, { det: [-5, 5], fc: 500, oct: 1, dec: 1.2, r: .6, wet: 0 }); cheer(36, 4, .5, x => Math.min(1, x * 8) * (1 - x) ** 1.5);

// ревербератор (FDN 4x4)
const wet = bus(); { const D = [1687, 2053, 2399, 2903].map(n => new Float32Array(n)), ix = [0, 0, 0, 0], lp = [0, 0, 0, 0]; for (let i = 0; i < N; i++) { const o = D.map((d, j) => d[ix[j]]), s = (o[0] + o[1] + o[2] + o[3]) / 2; for (let j = 0; j < 4; j++) { lp[j] += .55 * ((o[j] - s) * .86 - lp[j]); D[j][ix[j]] = lp[j] + (j % 2 ? send[1][i] : send[0][i]); ix[j] = (ix[j] + 1) % D[j].length; } wet[0][i] = o[0] + o[2]; wet[1][i] = o[1] + o[3]; } }

// сведение: сайдчейн, фильтр «стены» до 10-й доли, мягкий лимитер
const F = [new SVF(), new SVF()], res = [new Float32Array(N), new Float32Array(N)]; let peak = 0;
for (let i = 0; i < N; i++) { const b = i / SR / BT, x = Math.min(1, b / 10), fc = b < 10 ? 650 * (12000 / 650) ** (x ** 1.25) : 20000, gate = b >= 11 && b < 12 ? Math.max(0, 1 - (b - 11) * 5) : 1, sc = side[i];
  for (let c = 0; c < 2; c++) { let y = drums[c][i] * .85 + (music[c][i] * .9) * sc + wet[c][i] * .30 * (.4 + .6 * sc); if (b < 10) y = F[c].run(y, fc, 1) * 1.15; y = y * gate + fx[c][i] * .62 * (b >= 12 ? .5 + .5 * sc : 1); y = Math.tanh(y * 1.15); if (b < 12) y *= .55 + .27 * Math.min(1, b / 11); const t = i / N; if (b > 38) y *= Math.max(0, 1 - (b - 38) / 1.95) ** 1.3; res[c][i] = y; peak = Math.max(peak, Math.abs(y)); } }
const G = .79 / peak, buf = Buffer.alloc(44 + N * 4); buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) for (let c = 0; c < 2; c++) buf.writeInt16LE(Math.round(res[c][i] * G * 32767), 44 + i * 4 + c * 2);
fs.writeFileSync(process.argv[2] || 'music.wav', buf);
