// READY-MADE SCENES — usable straight from a script line, no drawing code needed:
//   { scene: { type: 'image', src: 'photo.jpg' }, text: '…' }            your own picture, slow zoom (Ken Burns)
//   { scene: { type: 'stat', value: '84', label: 'года', bg: '#2E4A7D' }, text: '…', events: [{ name: 'pop', word: '84', fx: 'pop' }] }
//   { scene: { type: 'text', title: 'Итог', sub: '…', bg: '#22252F' }, text: '…' }
// Images live in episodes/<slug>/assets/. Use only pictures you own or have the rights to.
(function () {
  const U = globalThis.U, P = globalThis.P, Studio = globalThis.Studio;
  const { clamp, ease } = U;
  const W = 1080, H = 1180;
  const IMG = {};
  const GEN = {};

  GEN.image = (o) => ({
    cam: false,
    draw(ctx, s) {
      const im = IMG[o.src];
      if (!im) { P.sky(ctx, W, H, '#2B2D42', '#1B1C28'); P.text(ctx, `нет картинки: ${o.src}`, W / 2, H / 2, { size: 48, color: '#FFD23F', maxW: 980 }); return; }
      const from = { zoom: 1.0, x: 0.5, y: 0.5, ...(o.from || {}) }, to = { zoom: 1.12, x: 0.5, y: 0.45, ...(o.to || {}) };
      const k = ease.inOutQuad(s.u), z = from.zoom + (to.zoom - from.zoom) * k;
      const fx = from.x + (to.x - from.x) * k, fy = from.y + (to.y - from.y) * k;
      const cover = Math.max(W / im.width, H / im.height) * z;
      const dw = im.width * cover, dh = im.height * cover;
      ctx.drawImage(im, clamp(W / 2 - fx * dw, W - dw, 0), clamp(H / 2 - fy * dh, H - dh, 0), dw, dh);
    },
  });

  GEN.stat = (o) => ({
    cam: { from: 1.0, to: 1.05 },
    draw(ctx, s) {
      const bg = o.bg || '#2E4A7D';
      ctx.fillStyle = P.rad(ctx, 540, 520, 60, 1000, [[0, G.tint(bg, 0.15)], [1, G.tint(bg, -0.25)]]); ctx.fillRect(0, 0, W, H);
      const first = Object.keys(s.ev)[0];
      const k = first ? s.on(first, 0.4) : P.pop(s.lt, 0.4);
      P.burst(ctx, 540, 470, 330 * k, 1, { color: o.accent || '#FFD23F', n: 16, inner: 0.7 });
      P.badge(ctx, 540, 470, 260, String(o.value), { k, bg: o.badge || '#E5484D', sub: o.label || '', size: 0.62, subSize: 0.2 });
      if (o.note) P.text(ctx, o.note, 540, 900, { size: 56, color: '#FFFFFF', weight: 500, alpha: clamp(s.lt / 0.4, 0, 1), maxW: 960 });
    },
  });

  GEN.text = (o) => ({
    cam: { from: 1.0, to: 1.04 },
    draw(ctx, s) {
      const bg = o.bg || '#22252F';
      ctx.fillStyle = P.lin(ctx, 0, 0, 0, H, [[0, G.tint(bg, 0.1)], [1, G.tint(bg, -0.15)]]); ctx.fillRect(0, 0, W, H);
      const k = P.pop(s.lt, 0.4);
      P.withPop(ctx, 540, 470, k, (c) => P.text(c, o.title || '', 0, 0, { size: 150, color: o.color || '#FFD23F', maxW: 960 }));
      if (o.sub) P.text(ctx, o.sub, 540, 640, { size: 60, color: '#FFFFFF', weight: 500, alpha: clamp((s.lt - 0.25) / 0.4, 0, 1), maxW: 960 });
    },
  });

  // turn a script line's scene (a name from scenes.js, or { type, … }) into a scene object
  GEN.resolve = (scene, SCENES) => {
    if (typeof scene === 'string') return SCENES[scene] || null;
    if (scene && GEN[scene.type]) return (scene.__built ||= GEN[scene.type](scene));
    return null;
  };
  // preload every image the episode's lines use (called once from film.js init)
  GEN.preload = async (lines, slug) => {
    for (const l of lines) {
      const sc = l.scene;
      if (sc && typeof sc === 'object' && sc.type === 'image' && !IMG[sc.src]) {
        try { IMG[sc.src] = await Studio.loadImage(`episodes/${slug}/assets/${sc.src}`); } catch (e) { console.error(String(e)); }
      }
    }
  };

  globalThis.GENERIC = GEN;
})();
