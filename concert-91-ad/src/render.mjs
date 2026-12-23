// node src/render.mjs                       — полный ролик
// node src/render.mjs --still 540 --out x.png [--config test.json] — один кадр
import { createRequire } from 'module'; import { spawn, execSync, execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const cfg = JSON.parse(fs.readFileSync(arg('config', path.join(root, 'config.json')), 'utf8')), TOTAL = 560, tmp = arg('tmp', path.join(os.tmpdir(), 'concert-91'));
fs.mkdirSync(tmp, { recursive: true });
const browser = await pw.chromium.launch();
const open = async () => { const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } }); p.on('pageerror', e => { console.error(e); process.exit(1); }); await p.goto(pathToFileURL(path.join(root, 'src/index.html')).href); await p.evaluate(c => init(c), cfg); return p; };
const shot = async (p, f, type) => Buffer.from((await p.evaluate(([f, t]) => { drawFrame(f); return document.getElementById('c').toDataURL(t, .97); }, [f, type])).split(',')[1], 'base64');
if (arg('still')) { const p = await open(), fs_ = arg('still').split(','), o = arg('out', 'still.png'); for (const f of fs_) fs.writeFileSync(fs_.length > 1 ? o.replace('.png', `-${f.padStart(3, '0')}.png`) : o, await shot(p, +f, 'image/png')); await browser.close(); process.exit(0); }
const wav = path.join(tmp, 'music.wav'); execFileSync(process.execPath, [path.join(root, 'src/music.mjs'), wav], { stdio: 'inherit' });
let next = 0; const n = +arg('jobs', Math.max(1, Math.min(4, os.cpus().length)));
await Promise.all([...Array(n)].map(async () => { const p = await open(); while (next < TOTAL) { const f = next++; fs.writeFileSync(path.join(tmp, `f${String(f).padStart(4, '0')}.jpg`), await shot(p, f, 'image/jpeg')); if (f % 60 === 0) console.log(`кадр ${f}/${TOTAL}`); } }));
await browser.close();
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(tmp, 'f%04d.jpg'), '-i', wav, '-frames:v', String(TOTAL), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-maxrate', '20M', '-bufsize', '30M', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '256k', '-t', String(TOTAL / 30), '-movflags', '+faststart', arg('out', path.join(root, 'concert-91.mp4'))], { stdio: 'inherit' });
ff.on('close', c => process.exit(c));
