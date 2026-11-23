// THE FRAME — the Shorts layout every episode shares (laid out like the reference video):
//   top    : the scene illustration, 1080 × artH, with a slow push-in, hard cut on every line
//   bottom : the same picture, blurred and dimmed, so the frame is never empty
//   seam   : one word at a time, Oswald Bold, white with a black outline, popping in as it is said
// Scenes come from episodes/<slug>/scenes.js (SCENES[name] = { draw(ctx, s), cam }), or are
// ready-made ones written straight into the script ({ type: 'image' | 'stat' | 'text', … }, lib/generic.js).
// Everything is a pure function of t, so any worker can render any frame.
(function () {
  const U = globalThis.U, G = globalThis.G, S = globalThis.SCORE, Studio = globalThis.Studio;
  const SERIES = S.SERIES, L = SERIES.layout, CAP = SERIES.captions;
  const { clamp, ease } = U;
  const W = G.W, H = G.H, AH = L.artH;
  const lines = S.lines, caps = S.captions;
  const SCENES = globalThis.SCENES || {}, GEN = globalThis.GENERIC;
  const sceneOf = (sc) => (GEN ? GEN.resolve(sc, SCENES) : SCENES[sc]);
  const sceneName = (sc) => (typeof sc === 'string' ? sc : (sc && sc.type) || '?');

  let art, actx, small, sctx;

  // ---------- which line / caption is on screen at t ----------
  function lineAt(t) {
    let k = 0;
    for (let i = 0; i < lines.length; i++) if (t >= (i ? lines[i].t : 0)) k = i;
    return k;
  }
  function captionAt(t) {
    let c = null;
    for (const x of caps) { if (x.t <= t + 1e-6 && t < x.end) c = x; if (x.t > t) break; }
    return c;
  }

  // the scene context handed to every scene's draw(ctx, s)
  function sceneCtx(k, t) {
    const l = lines[k];
    const t0 = k ? l.t : 0, t1 = l.cut;
    const ev = l.ev || {};
    return {
      t, line: l, k, W, H: AH, t0, t1, dur: t1 - t0,
      lt: t - t0, // seconds since the scene started
      u: clamp((t - t0) / (t1 - t0), 0, 1), // 0 → 1 through the scene
      ev, // absolute times of this line's events
      since: (name) => (name in ev ? t - ev[name] : -1e9), // seconds since an event (negative before it)
      on: (name, d = 0.35, e = ease.outBack) => (name in ev && t >= ev[name] ? e(clamp((t - ev[name]) / d, 0, 1)) : 0), // 0 → 1 as it happens
      words: l.words,
      beat: S.clock.phase(t), // 0 on every beat of the music
    };
  }

  function drawScene(ctx, t) {
    const k = lineAt(t);
    const s = sceneCtx(k, t);
    const sc = sceneOf(s.line.scene);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, AH); ctx.clip();
    // slow push-in (per scene: cam: false to turn it off, or { from, to, x, y })
    const cam = sc && sc.cam === false ? null : { from: 1, to: 1.07, x: 0.5, y: 0.5, ...((sc && sc.cam) || {}) };
    if (cam) {
      const z = cam.from + (cam.to - cam.from) * ease.inOutQuad(s.u);
      ctx.translate(W * cam.x, AH * cam.y); ctx.scale(z, z); ctx.translate(-W * cam.x, -AH * cam.y);
    }
    if (sc) (sc.draw || sc)(ctx, s);
    else { // a missing scene: a clear placeholder instead of a crash
      ctx.fillStyle = '#2B2D42'; ctx.fillRect(0, 0, W, AH);
      ctx.fillStyle = '#FFD23F'; ctx.font = '700 64px Oswald'; ctx.textAlign = 'center';
      ctx.fillText(`scene "${sceneName(s.line.scene)}" ?`, W / 2, AH / 2);
    }
    ctx.restore();
    return s;
  }

  // ---------- the caption ----------
  function drawCaption(ctx, t) {
    const c = captionAt(t);
    if (!c) return;
    const k = clamp((t - c.t) / CAP.pop, 0, 1);
    const sc = 0.78 + 0.22 * ease.outBack(k, 2.4);
    let size = CAP.size;
    ctx.font = `700 ${size}px Oswald`;
    const w = ctx.measureText(c.text).width;
    if (w > CAP.maxW) size = Math.floor(size * (CAP.maxW / w));
    ctx.save();
    ctx.translate(W / 2, CAP.y);
    ctx.scale(sc, sc);
    ctx.font = `700 ${size}px Oswald`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    // drop shadow (outline + fill, offset), then the outline, then the white face
    ctx.fillStyle = ctx.strokeStyle = CAP.shadow.color;
    ctx.lineWidth = CAP.strokeW;
    ctx.strokeText(c.text, CAP.shadow.x, CAP.shadow.y);
    ctx.fillText(c.text, CAP.shadow.x, CAP.shadow.y);
    ctx.strokeStyle = CAP.stroke;
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.hl ? CAP.highlight : CAP.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }

  Studio.film({
    fadeOut: 0.5,
    post: { paper: 0, grain: 0.035, vignette: 0 },
    async init() {
      await Studio.loadFont('Oswald', 'fonts/Oswald.ttf', '200 700');
      art = G.makeCanvas(W, AH); actx = art.getContext('2d');
      small = G.makeCanvas(Math.round(W / 8), Math.round(AH / 8)); sctx = small.getContext('2d');
      for (const sc of Object.values(SCENES)) if (sc && sc.init) await sc.init();
      if (GEN) await GEN.preload(lines, S.slug);
    },
    draw(ctx, t) {
      // 1. the scene, full resolution, into its own canvas (so the blurred band can reuse it)
      const scale = G.scale || 1;
      if (art.width !== Math.round(W * scale)) { art.width = Math.round(W * scale); art.height = Math.round(AH * scale); }
      actx.setTransform(scale, 0, 0, scale, 0, 0);
      actx.clearRect(0, 0, W, AH);
      actx.fillStyle = '#20232F'; actx.fillRect(0, 0, W, AH);
      drawScene(actx, t);

      // 2. the blurred band: the picture shrunk 8×, blurred, scaled back up to cover the frame
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.filter = 'blur(2px)';
      sctx.drawImage(art, 0, 0, small.width, small.height);
      sctx.filter = 'none';
      const cover = Math.max(W / W, H / AH) * 1.04;
      const bw = W * cover, bh = AH * cover;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, AH, W, H - AH); ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.filter = `blur(${Math.round(L.blur * 0.5)}px)`;
      ctx.drawImage(small, (W - bw) / 2, H - bh, bw, bh);
      ctx.filter = 'none';
      ctx.fillStyle = `rgba(10,10,16,${L.bottomDim})`;
      ctx.fillRect(0, AH, W, H - AH);
      ctx.restore();

      // 3. the sharp picture on top
      ctx.drawImage(art, 0, 0, W, AH);

      // 4. the word
      drawCaption(ctx, t);

      // 5. optional watermark in the blurred band
      if (SERIES.watermark) {
        ctx.save();
        ctx.font = '600 64px Oswald'; ctx.textAlign = 'center'; ctx.globalAlpha = 0.75;
        ctx.fillStyle = '#FFFFFF'; ctx.fillText(SERIES.watermark, W / 2, AH + (H - AH) * 0.55);
        ctx.restore();
      }
    },
  });
})();
