// THE SCORE — the single source of truth for music AND picture.
// In this series the voice is the clock: song.js speaks the episode script, measures every word
// and writes out/timeline.js. This file turns that timeline into what the film and the music read:
// scene times, caption words, events pinned to words, sections and sync markers.
(function () {
  const node = typeof require !== 'undefined' && typeof module !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const SERIES = node ? require('./series') : globalThis.SERIES;

  let TL = null;
  if (node) {
    const path = require('path'), fs = require('fs');
    const f = path.join(__dirname, 'out', 'timeline.js');
    if (fs.existsSync(f)) { delete require.cache[require.resolve(f)]; TL = require(f); }
    const want = process.env.EPISODE || SERIES.episode;
    if (TL && process.env.EPISODE && TL.slug !== want) TL = null; // stale: song.js rebuilds it
  } else TL = globalThis.TIMELINE;

  const slug = TL ? TL.slug : (node && process.env.EPISODE) || SERIES.episode;
  const EP = node ? require(`./episodes/${slug}/script`) : globalThis.EPISODE;
  const MUSIC_CFG = { ...SERIES.music, ...(EP.music || {}) };

  const FPS = SERIES.fps;
  const FORMAT = U.pickFormat(SERIES.format);
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = MU.makeClock({ bpm: MUSIC_CFG.bpm, offset: MUSIC_CFG.offset || 0 });
  const { T, BEAT } = clock;

  const lines = TL ? TL.lines : [];
  const captions = TL ? TL.captions : [];
  const DURATION = TL ? TL.duration : 4;

  // sections: one per line (the engine's levels/board tools use them)
  const S = {};
  lines.forEach((l, k) => { S[`${String(k + 1).padStart(2, '0')}-${typeof l.scene === 'string' ? l.scene : l.scene.type}`] = [k ? l.t : 0, l.cut]; });

  // markers: every scene cut (picture), every event with a sound (sound + picture)
  const markers = {};
  lines.forEach((l, k) => {
    if (k) markers[`cut${k + 1}`] = { t: l.t, sync: 'v' };
    for (const f of l.fx) markers[f.name.replace(/[^\w]/g, '_')] = { t: f.t, sync: 'a' };
  });

  // the chord loop the music plays (4 bars, repeated): warm lo-fi ii–V–I–vi in C
  const { m, makeChords } = MU;
  const LOOP = [['Dm9', 'A3 C4 E4 F4', 'D2'], ['G13', 'F3 B3 E4 A4', 'G1'], ['Cmaj9', 'E3 G3 B3 D4', 'C2'], ['Am9', 'G3 C4 E4 B4', 'A1']];
  const table = {}; LOOP.forEach(([n, notes, bass]) => { table[n] = { notes: notes.split(' '), bass }; });
  const bars = Math.ceil((DURATION - (MUSIC_CFG.offset || 0)) / clock.BAR) + 1;
  const rows = []; for (let b = 0; b < bars; b++) rows.push([b, 0, 4, LOOP[b % 4][0]]);
  const { chords, chordAt } = makeChords(clock, table, rows);

  const SCORE = { SERIES, EP, TL, slug, FPS, FORMAT, W, H, SAFE, DURATION, clock, T, BEAT, m, S, markers, lines, captions, chords, chordAt, MUSIC: MUSIC_CFG, STYLE: 'flat' };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
