// THE SOUND — speaks the episode, builds the timeline, then the music bed and the effects.
//   node song.js                         the episode named in series.js
//   EPISODE=ep02-something node song.js  another episode
// Writes out/timeline.js (the clock the film reads) and out/music.wav (voice + music + effects).
const fs = require('fs');
const path = require('path');
const { SR, Bus, OnePole, SVF, reverb } = require('./engine/audio/dsp');
const I = require('./engine/audio/instruments');
const MIX = require('./engine/audio/mix');
const Genre = require('./engine/audio/genres');
const Voice = require('./engine/audio/voice');
const MU = require('./engine/music');
const TLB = require('./lib/timeline');
const SERIES = require('./series');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });

// ---------- 1. the voice → the timeline ----------
const slug = process.env.EPISODE || SERIES.episode;
const EP = require(`./episodes/${slug}/script`);
const MC = { ...SERIES.music, ...(EP.music || {}) };
const series = { ...SERIES, voice: { ...SERIES.voice, ...(EP.voice || {}) }, timing: { ...SERIES.timing, ...(EP.timing || {}) } };
const clock0 = MU.makeClock({ bpm: MC.bpm, offset: MC.offset || 0 });
const tl = TLB.build(EP, series, { root: ROOT, clock: clock0 });
TLB.write(tl, ROOT);
console.log(`timeline: ${tl.lines.length} lines, ${tl.captions.length} captions, ${tl.duration.toFixed(2)}s → out/timeline.js`);

// ---------- 2. the score (reads the timeline just written) ----------
const sc = require('./score');
const { DURATION, clock, lines } = sc;
const N = Math.ceil(DURATION * SR);
const bus = () => new Bus(N);

// ---------- 3. voice bus ----------
const voice = bus();
{
  const hp = new OnePole(), pres = new SVF();
  for (const l of lines) {
    const x = Voice.decode(path.join(ROOT, l.wav));
    // level every line to the same loudness, cut the rumble, add a touch of presence (2.8 kHz)
    let s = 0, c = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.01) { s += x[i] * x[i]; c++; }
    const g = c ? Math.min(6, 0.13 / Math.sqrt(s / c)) : 0;
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) { const v = hp.hp(x[i] * g, 85); y[i] = v + 0.25 * pres.bp(v, 2800, 0.9); }
    voice.addMono(y, l.at, 1, 0);
  }
}

// ---------- 4. music bed ----------
const drums = bus(), bass = bus(), pad = bus(), keys = bus();
const bars = Math.ceil(DURATION / clock.BAR) + 1;
const { kicks } = Genre.play(MC.genre, { clock, from: 0, to: bars, chordAt: sc.chordAt, buses: { drums, bass, pad, keys }, gain: MC.gain });
// a soft pad under everything so the stops and the start are not empty
for (const c of sc.chords) {
  if (c.t0 >= DURATION) break;
  for (const n of c.notes) { const { L, R } = I.padNote(n, Math.min(c.t1, DURATION) - c.t0, { cutoff: 900, attack: 0.6, release: 1.2 }); pad.addStereo(L, R, c.t0, 0.035); }
}
const music = bus();
for (const [b, g] of [[drums, 0.55], [bass, 0.75], [pad, 1], [keys, 1.1]]) b.mixInto(music, g);
Genre.fx(MC.genre, music, { kicks, buses: [music] }); // tape wobble + vinyl, on the music only

// music: 'stop' → silence under that line until the next line; music: 'hit' → crash + boom at the line
const fx = bus();
lines.forEach((l, k) => {
  if (l.music === 'stop') MIX.gate(music, l.t - 0.03, l.cut + 0.0);
  if (l.music === 'hit') { fx.addMono(I.crash(7), l.t, 0.35, -0.1); fx.addMono(I.subBoom(1.6), l.t, 0.38); }
});

// ---------- 5. effects pinned to words, a soft swish on every cut ----------
const FX = {
  pop: (k) => [I.pop(1500 + (k % 3) * 300, 28 + k), 0.4],
  tick: () => [I.woodTick(1.2), 0.5],
  thud: () => [I.thud(75, 0.12), 0.45],
  ding: () => [I.ting(91), 0.32],
  whoosh: (k) => [I.noiseSweep(0.35, 600, 5200, { q: 0.9, pink: true, seed: 40 + k }), 0.22],
  stamp: () => [I.thwack(), 0.38],
};
let k = 0;
for (const l of lines) {
  for (const f of l.fx) {
    const make = FX[f.fx];
    if (!make) { console.warn(`unknown fx "${f.fx}" in ${f.name}`); continue; }
    const [smp, g] = make(k++);
    fx.addMono(smp, f.t - 0.005, g, ((k % 5) - 2) * 0.12);
  }
  if (l.i > 0) fx.addMono(I.noiseSweep(0.22, 2500, 900, { q: 0.8, pink: true, seed: 90 + l.i }), l.t - 0.12, 0.07, l.i % 2 ? 0.3 : -0.3);
}
const room = bus(); fx.mixInto(room, 0.25);

// ---------- 6. mix ----------
MIX.duck([music], voice, { depth: MC.duck, attack: 0.02, release: 0.35, threshold: 0.03 });
const stems = { voice, music, fx, room: reverb(room, { room: 0.6, damp: 0.4 }) };
const GAIN = { voice: 1.0, music: 0.5, fx: 0.7, room: 0.5 };
const mix = MIX.mixdown(stems, GAIN, { stemDir: process.env.STEMS ? OUT : null });
MIX.highpass(mix, 30);
MIX.fadeOut(mix, DURATION - 0.9, DURATION);
// ceiling 0.76 (≈ -2.4 dBFS): AAC encoding overshoots low thuds, this keeps the MP4 under 0 dBTP
const M = MIX.master(mix, 0.8, 0.76, { lufs: MC.lufs });
MIX.writeWav(path.join(OUT, 'music.wav'), mix);
console.log(`wrote out/music.wav (${DURATION.toFixed(2)}s, ${M.lufs !== undefined ? M.lufs.toFixed(1) + ' LUFS' : ''})`);
