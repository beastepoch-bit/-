// THE TIMELINE — turns an episode script into voice audio + exact word times + scene times.
//
// The voice is the clock of a Short: every scene lasts as long as its line is spoken, and every
// caption word appears when it is said. song.js calls build(); it writes out/timeline.js, which
// score.js (Node) and index.html (the browser) both load, so the picture and the sound share it.
//
// Script syntax (episodes/<slug>/script.js, `lines: [{ scene, text }]`):
//   {600 000|шестьсот тысяч}  the caption shows "600 000", the voice says "шестьсот тысяч"
//   {ДТП|дэтэпэ}              the same for abbreviations the voice reads badly
//   слово~слово               keep two words on screen together as one caption
//   a 1-letter word (в, и, а, с, к, у, о) is joined to the next word automatically
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const PUNCT_ONLY = /^[\p{P}\p{S}]+$/u;
const LETTERS = /[\p{L}\p{N}]/u;

// split on spaces that are not inside {…} groups
function rawTokens(src) {
  const out = [];
  let cur = '', depth = 0;
  for (const ch of src) {
    if (ch === '{') depth++;
    if (ch === '}') depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) { if (cur) out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

// one script line → { spoken, tokens: [{ text, b0, b1, hl }] } (b0/b1 = UTF-8 byte range in `spoken`)
function parseLine(src) {
  let spoken = '';
  const tokens = [];
  const bytes = (s) => Buffer.byteLength(s, 'utf8');
  let hlOpen = false;
  for (let raw of rawTokens(src)) {
    let hl = hlOpen;
    if (raw.startsWith('*')) { hl = true; hlOpen = true; raw = raw.slice(1); }
    // a closing * may sit before trailing punctuation: *минус*.
    const close = /\*([\p{P}]*)$/u.exec(raw);
    if (close) { raw = raw.slice(0, close.index) + close[1]; hlOpen = false; }
    let disp = '', say = '';
    for (const p of raw.split(/(\{[^}]*\})/).filter(Boolean)) {
      const g = /^\{([^|}]*)\|([^}]*)\}$/.exec(p);
      disp += g ? g[1] : p; say += g ? g[2] : p;
    }
    disp = disp.replace(/~/g, ' ').replace(/\*/g, '');
    say = say.replace(/~/g, ' ').replace(/\*/g, '');
    if (spoken) spoken += ' ';
    const b0 = bytes(spoken);
    spoken += say;
    tokens.push({ text: disp, b0, b1: bytes(spoken), hl });
  }
  return { spoken, tokens };
}

// caption units: punctuation-only tokens ("—") stick to the previous word, 1-letter words to the next
function captionUnits(tokens) {
  const out = [];
  for (const tk of tokens) {
    if (PUNCT_ONLY.test(tk.text) && out.length) { const p = out[out.length - 1]; p.text += ' ' + tk.text; p.b1 = Math.max(p.b1, tk.b1); continue; }
    out.push({ ...tk });
  }
  const res = [];
  for (let i = 0; i < out.length; i++) {
    const tk = out[i];
    const allShort = tk.text.split(' ').every((w) => { const b = w.replace(/[^\p{L}\p{N}]/gu, ''); return b.length === 1 && /\p{L}/u.test(b); });
    if (allShort && i + 1 < out.length && !/[.,!?;:…—]$/.test(tk.text)) {
      const nx = out[i + 1];
      out[i + 1] = { text: tk.text + ' ' + nx.text, b0: tk.b0, b1: nx.b1, hl: nx.hl };
      continue;
    }
    res.push(tk);
  }
  return res;
}

const sceneName = (sc) => (typeof sc === 'string' ? sc : (sc && sc.type) || 'scene');
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '');

function runTTS(jobs, { voice, rate, pitch, cacheDir, py }) {
  if (!jobs.length) return;
  const job = { voice, rate, pitch, out: cacheDir, lines: jobs };
  const r = spawnSync(py, ['-I', path.join(__dirname, 'tts_rhvoice.py')], { input: JSON.stringify(job), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error('RHVoice failed:\n' + (r.stderr || r.error));
  process.stderr.write(r.stderr);
}

// leading/trailing silence of a 16-bit wav → [startSec, endSec] of the voiced part
function voicedSpan(file) {
  const b = fs.readFileSync(file);
  const sr = b.readUInt32LE(24), data = b.indexOf('data') + 8;
  const n = (b.length - data) >> 1, hop = Math.round(sr / 100);
  let peak = 1;
  const e = [];
  for (let i = 0; i + hop <= n; i += hop) { let s = 0; for (let j = 0; j < hop; j++) { const v = b.readInt16LE(data + 2 * (i + j)); s += v * v; } e.push(Math.sqrt(s / hop)); peak = Math.max(peak, e[e.length - 1]); }
  let a = 0, z = e.length;
  while (a < z && e[a] < peak * 0.02) a++;
  while (z > a && e[z - 1] < peak * 0.02) z--;
  return [Math.max(0, (a - 2) / 100), Math.min(n / sr, (z + 3) / 100), n / sr];
}

/**
 * build(episode, series, { root, clock }) → timeline
 * clock: music clock (from engine/music.js makeClock) used to start every line on a 16th note,
 * so each scene cut lands on the music's grid.
 */
function build(episode, series, { root, clock }) {
  const v = { ...series.voice, ...(episode.voice || {}) };
  const cacheDir = path.join(root, 'out', '.tts');
  fs.mkdirSync(cacheDir, { recursive: true });
  const parsed = episode.lines.map((l, i) => {
    const p = parseLine(l.text);
    const say = l.say || p.spoken; // a line may override the whole spoken text (then captions are spread evenly)
    const id = crypto.createHash('sha1').update(JSON.stringify([v.engine || 'rhvoice', v.voice, v.rate, v.pitch, say])).digest('hex').slice(0, 16);
    return { ...l, i, ...p, say, id };
  });
  runTTS(parsed.filter((p) => !fs.existsSync(path.join(cacheDir, p.id + '.json'))).map((p) => ({ id: p.id, text: p.say })),
    { voice: v.voice, rate: v.rate, pitch: v.pitch || 0, cacheDir, py: process.env.PYTHON || 'python3' });

  const lead = series.timing.lead; // silence before the first word
  const minGap = series.timing.gap; // pause between lines
  const grid = clock.BEAT / 4;
  let cursor = lead;
  const lines = [];
  for (const p of parsed) {
    const meta = JSON.parse(fs.readFileSync(path.join(cacheDir, p.id + '.json'), 'utf8'));
    const wav = path.join(cacheDir, p.id + '.wav');
    const [v0, v1] = voicedSpan(wav);
    // the voiced part starts on the next 16th note of the music after the cursor
    const start = Math.ceil((cursor - clock.OFFSET) / grid - 1e-6) * grid + clock.OFFSET;
    const at = start - v0; // when the wav file starts playing
    const words = meta.words.map((w) => ({ ...w, t: at + w.t, end: at + w.end }));
    const units = captionUnits(p.tokens).map((u) => {
      const hit = p.say === p.spoken ? words.filter((w) => w.pos < u.b1 && w.pos + w.len > u.b0) : [];
      return { text: u.text, hl: !!u.hl, t: hit.length ? Math.min(...hit.map((w) => w.t)) : null, end: hit.length ? Math.max(...hit.map((w) => w.end)) : null };
    });
    // anything unmatched (or a `say` override): spread evenly over the voiced span by letter count
    if (units.some((u) => u.t === null)) {
      const tot = units.reduce((a, u) => a + Math.max(2, u.text.replace(/[^\p{L}\p{N}]/gu, '').length), 0);
      let acc = 0;
      units.forEach((u) => { const len = Math.max(2, u.text.replace(/[^\p{L}\p{N}]/gu, '').length); u.t = at + v0 + ((v1 - v0) * acc) / tot; acc += len; u.end = at + v0 + ((v1 - v0) * acc) / tot; });
    }
    units[0].t = Math.max(units[0].t, at + v0);
    for (let k = 1; k < units.length; k++) units[k].t = Math.max(units[k].t, units[k - 1].t + 0.08);
    const end = at + v1;
    // events pinned to a word: the start of the caption that contains it
    const ev = {}, fx = [];
    for (const e of p.events || []) {
      const u = units.find((x) => norm(x.text).includes(norm(e.word)));
      if (!u) throw new Error(`line ${p.i + 1} (${sceneName(p.scene)}): event "${e.name}" word "${e.word}" is not in the line`);
      ev[e.name] = +u.t.toFixed(4);
      if (e.fx) fx.push({ t: ev[e.name], fx: e.fx, name: `${String(p.i + 1).padStart(2, '0')}-${sceneName(p.scene)}.${e.name}` });
    }
    lines.push({ i: p.i, scene: p.scene, text: p.text, spoken: p.say, music: p.music || null, wav: path.relative(root, wav), at: +at.toFixed(4), t: +start.toFixed(4), end: +end.toFixed(4),
      words: units.map((u) => ({ text: u.text, hl: u.hl, t: +u.t.toFixed(4), end: +u.end.toFixed(4) })), ev, fx });
    cursor = end + (p.pause ?? minGap);
  }
  // scenes cut when the next line starts; a caption stays until the next caption appears
  lines.forEach((l, k) => { l.cut = k + 1 < lines.length ? lines[k + 1].t : null; });
  const duration = +(lines[lines.length - 1].end + series.timing.tail).toFixed(3);
  lines[lines.length - 1].cut = duration;
  const captions = [];
  lines.forEach((l) => l.words.forEach((w) => captions.push({ text: w.text, hl: w.hl, t: w.t, line: l.i })));
  captions.forEach((c, k) => { c.end = +(k + 1 < captions.length ? captions[k + 1].t : lines[lines.length - 1].end + 0.35).toFixed(4); });
  return { slug: episode.slug, title: episode.title, duration, bpm: clock.bpmAt ? clock.bpmAt(0) : null, lines, captions };
}

function write(tl, root) {
  const file = path.join(root, 'out', 'timeline.js');
  const body = JSON.stringify(tl, null, 1);
  fs.writeFileSync(file, `// generated by song.js from episodes/${tl.slug}/script.js — do not edit\n(function () { const TL = ${body};\n  if (typeof module !== 'undefined' && module.exports) module.exports = TL; else globalThis.TIMELINE = TL; })();\n`);
  return file;
}

module.exports = { build, write, parseLine, captionUnits };
