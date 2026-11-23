// THE SERIES DRAWING KIT (browser) — flat illustrations every episode can reuse.
// Everything is drawn with plain canvas paths: crisp edges, clean fills, soft shadows.
// Scenes call P.* inside their draw(ctx, s); all sizes are in the 1080 × 1180 picture space.
(function () {
  const U = globalThis.U, Ch = globalThis.Ch;
  const { clamp, lerp, ease } = U;
  const P = {};
  const TAU = Math.PI * 2;

  P.C = {
    ink: '#22252F', inkSoft: '#3A3F52', white: '#FFFFFF', cream: '#FFF6E8', paper: '#F5EFE4',
    sky: '#A9DBF0', sky2: '#E9F7FC', sun: '#E8473B', sunGlow: '#FFB199',
    road: '#4B5160', road2: '#3F4452', lane: '#F4F1E8', curb: '#C9C4B8',
    grass: '#8DC56C', grass2: '#6FAE57', hill: '#A7D38A', hill2: '#7FB874',
    sakura: '#F7B8CB', sakura2: '#F08FAE',
    yellow: '#FFD23F', orange: '#FF9F43', green: '#2FB57A', lime: '#B8D94A', red: '#E5484D', blue: '#3C7DD9', navy: '#2B3A67',
    glass: '#2E3B4E', glass2: '#4D6683', chrome: '#D9DEE5', tire: '#262830', hub: '#C9CED6',
    skin: '#F2CBA8', hairGrey: '#E7E5E0', wall: '#F3E3CC', wall2: '#E8D2B3', wood: '#C98E5A', wood2: '#A9713F',
  };
  const C = P.C;

  // ---------- basics ----------
  P.rr = (ctx, x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  };
  P.fillRR = (ctx, x, y, w, h, r, fill) => { P.rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); };
  P.circle = (ctx, x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fillStyle = fill; ctx.fill(); };
  P.ellipse = (ctx, x, y, rx, ry, fill, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); ctx.fillStyle = fill; ctx.fill(); };
  P.poly = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
  P.lin = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  P.rad = (ctx, x, y, r0, r1, stops) => { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  P.shadow = (ctx, x, y, rx, ry, a = 0.22) => { P.ellipse(ctx, x, y, rx, ry, `rgba(20,24,40,${a})`); };
  P.stroke = (ctx, pts, color, lw, cap = 'round') => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke(); };

  // text in the series font (Oswald), optionally outlined
  P.text = (ctx, str, x, y, { size = 80, weight = 700, color = C.ink, align = 'center', baseline = 'middle', stroke = null, strokeW = 10, font = 'Oswald', alpha = 1, maxW = 0 } = {}) => {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${weight} ${size}px ${font}`;
    if (maxW) { const w = ctx.measureText(str).width; if (w > maxW) ctx.font = `${weight} ${Math.floor((size * maxW) / w)}px ${font}`; }
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.lineJoin = 'round';
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = strokeW; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
    ctx.restore();
  };

  // ---------- timing helpers ----------
  P.pop = (since, d = 0.35, s = 2.2) => (since <= 0 ? 0 : ease.outBack(clamp(since / d, 0, 1), s));
  P.inn = (since, d = 0.3) => (since <= 0 ? 0 : ease.outCubic(clamp(since / d, 0, 1)));
  P.shake = (since, amp = 14, decay = 9) => {
    if (since < 0 || since > 1) return [0, 0];
    const a = amp * Math.exp(-decay * since);
    return [a * Math.sin(since * 73), a * Math.cos(since * 61)];
  };
  P.bob = (t, amp = 4, f = 2.2, ph = 0) => amp * Math.sin(TAU * f * t + ph);
  P.withPop = (ctx, x, y, k, fn) => { if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); fn(ctx); ctx.restore(); };

  // ---------- backgrounds ----------
  P.sky = (ctx, W, H, top = C.sky, bottom = C.sky2) => { ctx.fillStyle = P.lin(ctx, 0, 0, 0, H, [[0, top], [1, bottom]]); ctx.fillRect(0, 0, W, H); };
  P.sun = (ctx, x, y, r, { color = C.sun, glow = true } = {}) => {
    if (glow) P.circle(ctx, x, y, r * 1.55, P.rad(ctx, x, y, r * 0.9, r * 1.55, [[0, 'rgba(255,170,150,0.55)'], [1, 'rgba(255,170,150,0)']]));
    P.circle(ctx, x, y, r, color);
  };
  P.cloud = (ctx, x, y, s = 1, color = 'rgba(255,255,255,0.92)') => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.arc(-60, 10, 42, 0, TAU); ctx.arc(-10, -14, 58, 0, TAU); ctx.arc(52, 4, 46, 0, TAU); ctx.arc(10, 22, 44, 0, TAU);
    ctx.fill(); ctx.restore();
  };
  // rolling hills: a smooth ridge at height y, scrolled by `off` px
  P.hills = (ctx, W, y, color, { amp = 40, wave = 420, off = 0, seed = 1, bottom = 2000 } = {}) => {
    ctx.beginPath(); ctx.moveTo(-10, bottom);
    for (let x = -10; x <= W + 10; x += 12) {
      const u = (x + off) / wave;
      ctx.lineTo(x, y - amp * (0.6 * Math.sin(u * TAU + seed) + 0.4 * Math.sin(u * TAU * 2.3 + seed * 3)));
    }
    ctx.lineTo(W + 10, bottom); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  };
  // falling sakura petals (deterministic)
  P.petals = (ctx, t, W, H, { n = 18, seed = 3, color = C.sakura, speed = 1 } = {}) => {
    for (let i = 0; i < n; i++) {
      const r = (k) => U.hash(seed, i, k);
      const fall = (60 + 60 * r(1)) * speed;
      const y = ((r(2) * (H + 200) + t * fall) % (H + 200)) - 100;
      const x = (r(3) * W + 40 * Math.sin(t * (0.8 + r(4)) + i)) % W;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + r(5)) + i);
      P.ellipse(ctx, 0, 0, 11 + 5 * r(6), 7, i % 3 ? color : C.sakura2);
      ctx.restore();
    }
  };
  // a side-view road strip from y to y+h with dashes scrolling by `scroll` px
  P.roadSide = (ctx, W, y, h, scroll = 0) => {
    ctx.fillStyle = C.curb; ctx.fillRect(0, y - 14, W, 14);
    ctx.fillStyle = C.road; ctx.fillRect(0, y, W, h);
    ctx.fillStyle = C.lane;
    const gap = 220, len = 120, off = ((scroll % gap) + gap) % gap;
    for (let x = -gap - off; x < W + gap; x += gap) ctx.fillRect(x, y + h * 0.55, len, 12);
  };

  // ---------- the elderly-driver mark (four leaves, after Japan's 高齢運転者標識) ----------
  P.mark = (ctx, cx, cy, size, k = 1, rot = 0) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(k * size / 200, k * size / 200);
    // each leaf is a rounded petal with a sharp corner pointing at the centre; the pairs are offset
    // so the four together read as the mark's S-shaped clover
    const leaf = (x, y, w, h, sharp, fill, grow = 0) => {
      const r = Math.min(w, h) * 0.5 + grow, rs = 6 + grow * 0.3, rad = [r, r, r, r];
      rad[sharp] = rs;
      ctx.beginPath(); ctx.roundRect(x - grow, y - grow, w + 2 * grow, h + 2 * grow, rad); ctx.fillStyle = fill; ctx.fill();
    };
    // [x, y, w, h, sharp corner (0 tl, 1 tr, 2 br, 3 bl), colour]
    const L = [[-96, -104, 92, 106, 2, '#1E9E7A'], [4, -90, 92, 104, 3, '#F7D548'], [-96, 10, 92, 100, 1, '#C7DC4E'], [4, 22, 92, 96, 0, '#F59A2F']];
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
    for (const [x, y, w, h, sh] of L) leaf(x, y, w, h, sh, '#FFFFFF', 9);
    ctx.restore();
    for (const [x, y, w, h, sh, col] of L) leaf(x, y, w, h, sh, col);
    ctx.restore();
  };

  // ---------- cars ----------
  // side view, facing right. (x, y) = the ground under the car's centre. Length ≈ 540·s.
  P.carSide = (ctx, x, y, s = 1, { color = '#F3E6D2', wheel = 0, driver = true, mark = 0, bob = 0, lights = true } = {}) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    P.shadow(ctx, 0, -2, 270, 22, 0.25);
    ctx.translate(0, bob);
    const dark = G.tint(color, -0.18), darker = G.tint(color, -0.32);
    // cabin
    P.poly(ctx, [[-235, -205], [-205, -338], [95, -338], [218, -205]], color);
    // windows
    P.poly(ctx, [[-212, -212], [-186, -318], [-48, -318], [-48, -212]], C.glass);
    P.poly(ctx, [[-30, -212], [-30, -318], [86, -318], [190, -212]], C.glass);
    if (driver) { // a grey-haired driver with glasses
      ctx.save(); P.poly(ctx, [[-30, -212], [-30, -318], [86, -318], [190, -212]], C.glass); ctx.clip();
      P.ellipse(ctx, 40, -190, 62, 40, '#6E8FB3');
      P.circle(ctx, 45, -262, 36, C.skin);
      ctx.beginPath(); ctx.arc(40, -270, 38, Math.PI * 1.02, Math.PI * 1.98); ctx.fillStyle = C.hairGrey; ctx.fill();
      P.circle(ctx, 22, -262, 16, C.hairGrey);
      ctx.lineWidth = 4; ctx.strokeStyle = '#2A2A2A'; ctx.beginPath(); ctx.arc(66, -262, 10, 0, TAU); ctx.stroke();
      P.stroke(ctx, [[56, -262], [40, -264]], '#2A2A2A', 4);
      ctx.restore();
    }
    // glass shine
    ctx.save(); ctx.globalAlpha = 0.18; P.poly(ctx, [[110, -300], [130, -300], [80, -220], [60, -220]], '#FFFFFF'); ctx.restore();
    // body
    P.fillRR(ctx, -270, -215, 540, 160, 52, color);
    P.fillRR(ctx, -270, -110, 540, 44, 22, dark); // skirt
    // wheel arches
    for (const wx of [-160, 165]) P.circle(ctx, wx, -62, 76, darker);
    // door line + handle
    P.stroke(ctx, [[-40, -205], [-40, -95]], dark, 5);
    P.fillRR(ctx, -16, -170, 40, 10, 5, dark);
    // lights
    P.fillRR(ctx, 238, -190, 30, 34, 12, lights ? '#FFF3B0' : '#DDD');
    P.fillRR(ctx, -272, -196, 22, 46, 8, '#E5484D');
    if (mark > 0) P.mark(ctx, -205, -150, 58, mark);
    // wheels
    for (const wx of [-160, 165]) {
      P.circle(ctx, wx, -62, 62, C.tire);
      P.circle(ctx, wx, -62, 34, C.hub);
      ctx.save(); ctx.translate(wx, -62); ctx.rotate(wheel);
      for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); P.fillRR(ctx, -5, -30, 10, 24, 4, '#9AA1AC'); }
      ctx.restore();
      P.circle(ctx, wx, -62, 9, '#7D848F');
    }
    ctx.restore();
  };

  // rear view, big. (cx, y) = the ground under the bumper's centre. Width ≈ 660·s.
  P.carRear = (ctx, cx, y, s = 1, { color = '#2F3341', mark = 0, markRot = 0.0, plate = '12-34' } = {}) => {
    ctx.save(); ctx.translate(cx, y); ctx.scale(s, s);
    P.shadow(ctx, 0, 0, 360, 30, 0.3);
    const dark = G.tint(color, -0.25), light = G.tint(color, 0.18);
    // tyres
    P.fillRR(ctx, -300, -90, 100, 90, 18, C.tire); P.fillRR(ctx, 200, -90, 100, 90, 18, C.tire);
    // body
    ctx.beginPath();
    ctx.moveTo(-330, -120); ctx.lineTo(-330, -400); ctx.quadraticCurveTo(-320, -440, -270, -455);
    ctx.lineTo(-245, -600); ctx.quadraticCurveTo(-240, -640, -200, -645); ctx.lineTo(200, -645);
    ctx.quadraticCurveTo(240, -640, 245, -600); ctx.lineTo(270, -455); ctx.quadraticCurveTo(320, -440, 330, -400);
    ctx.lineTo(330, -120); ctx.quadraticCurveTo(330, -80, 290, -80); ctx.lineTo(-290, -80); ctx.quadraticCurveTo(-330, -80, -330, -120);
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    // highlight band
    ctx.save(); ctx.clip(); ctx.globalAlpha = 0.25; ctx.fillStyle = P.lin(ctx, -330, 0, 330, 0, [[0, 'rgba(255,255,255,0)'], [0.3, 'rgba(255,255,255,0.5)'], [0.55, 'rgba(255,255,255,0)']]); ctx.fillRect(-330, -660, 660, 600); ctx.restore();
    // rear window
    ctx.beginPath(); ctx.moveTo(-215, -620); ctx.lineTo(215, -620); ctx.lineTo(238, -470); ctx.lineTo(-238, -470); ctx.closePath();
    ctx.fillStyle = P.lin(ctx, 0, -620, 0, -470, [[0, '#55708F'], [1, '#26313F']]); ctx.fill();
    ctx.save(); ctx.globalAlpha = 0.2; P.poly(ctx, [[-120, -615], [-60, -615], [-150, -475], [-210, -475]], '#FFFFFF'); ctx.restore();
    // tail lights
    for (const sx of [-1, 1]) {
      ctx.save(); ctx.scale(sx, 1);
      P.fillRR(ctx, 250, -440, 82, 210, 26, '#C8323A');
      P.fillRR(ctx, 262, -425, 58, 70, 16, '#F05A62');
      P.fillRR(ctx, 262, -345, 58, 50, 14, '#F4F4F4');
      P.fillRR(ctx, 262, -285, 58, 44, 14, '#F7A23A');
      ctx.restore();
    }
    // tailgate line, handle, bumper
    P.stroke(ctx, [[-240, -455], [240, -455]], dark, 6);
    P.fillRR(ctx, -60, -420, 120, 18, 9, dark);
    P.fillRR(ctx, -340, -175, 680, 95, 30, dark);
    P.fillRR(ctx, -300, -150, 600, 12, 6, light);
    // plate
    P.fillRR(ctx, -105, -345, 210, 108, 12, '#F7F7F2');
    ctx.lineWidth = 5; ctx.strokeStyle = '#2C8A55'; P.rr(ctx, -97, -337, 194, 92, 8); ctx.stroke();
    P.text(ctx, plate, 0, -276, { size: 56, color: '#2C8A55', weight: 700 });
    P.text(ctx, '500', 0, -318, { size: 22, color: '#2C8A55', weight: 600 });
    if (mark > 0) P.mark(ctx, 172, -335, 128, mark, markRot);
    ctx.restore();
  };

  // top view, facing up. (cx, cy) = centre. Length ≈ 300·s.
  P.carTop = (ctx, cx, cy, s = 1, { color = '#F3E6D2', rot = 0, mark = 0, blink = 0 } = {}) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
    P.fillRR(ctx, -78, -146, 156, 300, 50, 'rgba(10,12,20,0.25)');
    P.fillRR(ctx, -80, -152, 160, 300, 52, color);
    P.fillRR(ctx, -94, -80, 18, 26, 6, G.tint(color, -0.2)); P.fillRR(ctx, 76, -80, 18, 26, 6, G.tint(color, -0.2));
    P.poly(ctx, [[-62, -88], [62, -88], [52, -40], [-52, -40]], C.glass); // windshield
    P.fillRR(ctx, -56, -40, 112, 120, 18, G.tint(color, 0.12)); // roof
    P.poly(ctx, [[-54, 82], [54, 82], [62, 110], [-62, 110]], C.glass); // rear glass
    P.fillRR(ctx, -66, -150, 34, 14, 7, '#FFF3B0'); P.fillRR(ctx, 32, -150, 34, 14, 7, '#FFF3B0');
    P.fillRR(ctx, -66, 134, 34, 12, 6, '#E5484D'); P.fillRR(ctx, 32, 134, 34, 12, 6, '#E5484D');
    if (blink > 0) { P.circle(ctx, -70, -128, 16, `rgba(255,170,40,${blink})`); }
    if (mark > 0) P.mark(ctx, 0, 124, 40, mark);
    ctx.restore();
  };

  P.taxi = (ctx, x, y, s = 1) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    P.carSide(ctx, 0, 0, 1, { color: '#FFC83D', driver: false });
    P.fillRR(ctx, -70, -385, 140, 52, 12, '#FFFFFF');
    P.text(ctx, 'TAXI', 0, -358, { size: 40, color: '#22252F' });
    P.fillRR(ctx, -270, -150, 540, 22, 0, '#22252F');
    for (let i = 0; i < 12; i++) if (i % 2 === 0) P.fillRR(ctx, -270 + i * 45, -150, 45, 22, 0, '#FFFFFF');
    ctx.restore();
  };
  P.bus = (ctx, x, y, s = 1) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    P.shadow(ctx, 0, -2, 330, 22, 0.25);
    P.fillRR(ctx, -320, -420, 640, 360, 40, '#F7F4EC');
    P.fillRR(ctx, -320, -200, 640, 60, 0, '#2FB57A');
    for (let i = 0; i < 5; i++) P.fillRR(ctx, -290 + i * 112, -390, 92, 140, 14, C.glass);
    P.fillRR(ctx, 238, -390, 70, 300, 12, C.glass2);
    P.fillRR(ctx, 245, -455, 60, 40, 8, '#22252F');
    P.text(ctx, '12', 275, -435, { size: 30, color: '#FFD23F' });
    for (const wx of [-200, 190]) { P.circle(ctx, wx, -62, 60, C.tire); P.circle(ctx, wx, -62, 30, C.hub); }
    ctx.restore();
  };
  P.bag = (ctx, x, y, s = 1) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    P.shadow(ctx, 0, 0, 150, 18, 0.2);
    ctx.lineWidth = 18; ctx.strokeStyle = '#B5622E'; ctx.beginPath(); ctx.arc(0, -300, 70, Math.PI, 0); ctx.stroke();
    P.poly(ctx, [[-150, -300], [150, -300], [170, 0], [-170, 0]], '#F59A4A');
    P.poly(ctx, [[-150, -300], [150, -300], [152, -270], [-152, -270]], '#D97A35');
    P.circle(ctx, 0, -140, 62, '#FFF6E8');
    P.text(ctx, '%', 0, -140, { size: 84, color: '#E5484D' });
    ctx.restore();
  };
  P.ramen = (ctx, x, y, s = 1, t = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    P.shadow(ctx, 0, 0, 220, 24, 0.22);
    // steam
    ctx.save(); ctx.globalAlpha = 0.55; ctx.lineWidth = 12; ctx.strokeStyle = '#FFFFFF'; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); for (let k = 0; k <= 10; k++) { const yy = -260 - k * 18; const xx = i * 70 + 14 * Math.sin(k * 0.8 + t * 4 + i); k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke(); }
    ctx.restore();
    // bowl
    P.ellipse(ctx, 0, -200, 230, 56, '#C8473F');
    P.ellipse(ctx, 0, -200, 210, 44, '#F2C07A'); // broth
    // noodles
    ctx.save(); ctx.lineWidth = 9; ctx.strokeStyle = '#FFE7A3'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(-60 + i * 26, -196, 70, 18, 0.2, 0.2, Math.PI - 0.2); ctx.stroke(); } ctx.restore();
    // egg, naruto, nori, onion
    P.ellipse(ctx, -95, -210, 44, 26, '#FFFFFF'); P.ellipse(ctx, -95, -210, 20, 14, '#F7A823');
    P.circle(ctx, 70, -212, 30, '#FFFFFF'); ctx.lineWidth = 6; ctx.strokeStyle = '#F08FAE'; ctx.beginPath(); ctx.arc(70, -212, 14, 0, 5); ctx.stroke();
    P.poly(ctx, [[120, -250], [175, -240], [165, -180], [112, -190]], '#22392E');
    for (let i = 0; i < 6; i++) P.circle(ctx, -20 + (i % 3) * 22, -188 - Math.floor(i / 3) * 18, 7, '#6DBE45');
    ctx.beginPath(); ctx.moveTo(-232, -200); ctx.quadraticCurveTo(-200, -10, 0, -8); ctx.quadraticCurveTo(200, -10, 232, -200); ctx.ellipse(0, -200, 232, 58, 0, 0, Math.PI); ctx.fillStyle = '#C8473F'; ctx.fill();
    ctx.save(); ctx.globalAlpha = 0.9; ctx.lineWidth = 8; ctx.strokeStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(-140, -110); ctx.lineTo(-60, -110); ctx.moveTo(60, -110); ctx.lineTo(140, -110); ctx.stroke(); ctx.restore();
    P.fillRR(ctx, -70, -24, 140, 24, 6, '#A83A33');
    // chopsticks
    P.stroke(ctx, [[150, -330], [250, -150]], '#C98E5A', 12); P.stroke(ctx, [[185, -340], [270, -160]], '#B97E4A', 12);
    ctx.restore();
  };

  // ---------- documents, signs, symbols ----------
  // a driving licence (generic, Japanese-style): (x, y) = top-left, width w
  P.card = (ctx, x, y, w, { band = '#E9C44A', title = '運転免許証', rot = 0 } = {}) => {
    const h = w * 0.63, k = w / 500;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot); ctx.translate(-w / 2, -h / 2);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 24 * k; ctx.shadowOffsetY = 10 * k;
    P.fillRR(ctx, 0, 0, w, h, 22 * k, '#F2F7F4'); ctx.restore();
    P.fillRR(ctx, 0, 0, w, 58 * k, 22 * k, '#BFE0CF'); ctx.fillStyle = '#BFE0CF'; ctx.fillRect(0, 30 * k, w, 28 * k);
    ctx.save(); ctx.font = `700 ${30 * k}px "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif`; ctx.fillStyle = '#2C6B4C'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(title, w / 2, 30 * k); ctx.restore();
    P.fillRR(ctx, 330 * k, 90 * k, 140 * k, 170 * k, 10 * k, '#DCE6EA'); // photo
    P.circle(ctx, 400 * k, 160 * k, 38 * k, '#AFBDC6'); P.ellipse(ctx, 400 * k, 250 * k, 62 * k, 44 * k, '#AFBDC6');
    ctx.save(); P.rr(ctx, 330 * k, 90 * k, 140 * k, 170 * k, 10 * k); ctx.clip(); P.ellipse(ctx, 400 * k, 128 * k, 40 * k, 18 * k, C.hairGrey); ctx.restore();
    for (let i = 0; i < 5; i++) P.fillRR(ctx, 30 * k, (90 + i * 36) * k, (i % 2 ? 210 : 270) * k, 16 * k, 8 * k, '#C9D3D8');
    P.fillRR(ctx, 30 * k, 270 * k, 280 * k, 26 * k, 8 * k, band);
    ctx.restore();
  };

  P.stopwatch = (ctx, cx, cy, r, angle = 0, { face = '#FFFFFF', rim = '#2B3A67', hand = '#E5484D' } = {}) => {
    P.fillRR(ctx, cx - r * 0.16, cy - r * 1.32, r * 0.32, r * 0.22, r * 0.05, rim);
    P.fillRR(ctx, cx - r * 0.06, cy - r * 1.14, r * 0.12, r * 0.2, 0, rim);
    P.circle(ctx, cx, cy, r, rim); P.circle(ctx, cx, cy, r * 0.86, face);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.stroke(ctx, [[cx + Math.sin(a) * r * 0.72, cy - Math.cos(a) * r * 0.72], [cx + Math.sin(a) * r * 0.8, cy - Math.cos(a) * r * 0.8]], '#9AA3B5', r * 0.04); }
    P.stroke(ctx, [[cx, cy], [cx + Math.sin(angle) * r * 0.68, cy - Math.cos(angle) * r * 0.68]], hand, r * 0.07);
    P.circle(ctx, cx, cy, r * 0.08, hand);
  };

  // the Sivtsev eye chart (Ш Б / М Н К / Ы М Б Ш …) every Russian viewer knows
  P.eyeChart = (ctx, x, y, w, h, blur = 0) => {
    ctx.save();
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
    P.fillRR(ctx, x, y, w, h, 18, '#FFFFFF'); ctx.restore();
    const rows = ['Ш Б', 'М Н К', 'Ы М Б Ш', 'Б Ы Н К М', 'И Н Ш М К', 'Н К И Б М Ш'];
    if (blur > 0) ctx.filter = `blur(${blur}px)`;
    let yy = y + h * 0.13;
    rows.forEach((r, i) => {
      const size = h * (0.16 - i * 0.022);
      P.text(ctx, r, x + w / 2, yy, { size, weight: 600, color: '#1E1E1E', font: 'Oswald' });
      yy += size * 1.25 + h * 0.012;
    });
    ctx.filter = 'none';
    ctx.restore();
  };

  P.check = (ctx, cx, cy, r, k = 1, { bg = '#2FB57A', fg = '#FFFFFF' } = {}) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    P.circle(ctx, 0, 0, r * 1.12, 'rgba(47,181,122,0.25)');
    P.circle(ctx, 0, 0, r, bg);
    P.stroke(ctx, [[-r * 0.45, 0], [-r * 0.1, r * 0.35], [r * 0.5, -r * 0.35]], fg, r * 0.2);
    ctx.restore();
  };
  P.question = (ctx, cx, cy, size, k = 1, { color = '#FFD23F', stroke = '#22252F', rot = 0 } = {}) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(k, k);
    P.text(ctx, '?', 0, 0, { size, color, stroke, strokeW: size * 0.09, weight: 700 });
    ctx.restore();
  };
  P.warnSign = (ctx, cx, cy, r, k = 1) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    const tri = (rr, fill) => P.poly(ctx, [[0, -rr], [rr * 0.95, rr * 0.68], [-rr * 0.95, rr * 0.68]], fill);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 10; tri(r * 1.12, '#E5484D'); ctx.restore();
    tri(r * 0.82, '#FFFFFF');
    P.fillRR(ctx, -r * 0.08, -r * 0.42, r * 0.16, r * 0.62, r * 0.08, '#22252F');
    P.circle(ctx, 0, r * 0.38, r * 0.1, '#22252F');
    ctx.restore();
  };
  // a round badge with a number: P.badge(ctx, x, y, 120, '84', { sub: 'года' })
  P.badge = (ctx, cx, cy, r, str, { k = 1, bg = '#E5484D', fg = '#FFFFFF', sub = '', subSize = 0.3, size = 0.78 } = {}) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; P.circle(ctx, 0, 0, r, bg); ctx.restore();
    P.circle(ctx, 0, 0, r * 0.88, G.tint(bg, 0.08));
    P.text(ctx, str, 0, sub ? -r * 0.12 : r * 0.02, { size: r * size, color: fg, maxW: r * 1.6 });
    if (sub) P.text(ctx, sub, 0, r * 0.48, { size: r * subSize, color: fg, weight: 500 });
    ctx.restore();
  };
  // a rubber stamp with a word
  P.stamp = (ctx, cx, cy, str, k = 1, { color = '#E5484D', rot = -0.12, size = 120 } = {}) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(k, k);
    ctx.font = `700 ${size}px Oswald`; const w = ctx.measureText(str).width + size * 0.6, h = size * 1.3;
    ctx.lineWidth = size * 0.09; ctx.strokeStyle = color; P.rr(ctx, -w / 2, -h / 2, w, h, size * 0.18); ctx.stroke();
    ctx.globalAlpha = 0.12; P.fillRR(ctx, -w / 2, -h / 2, w, h, size * 0.18, color); ctx.globalAlpha = 1;
    P.text(ctx, str, 0, size * 0.04, { size, color });
    ctx.restore();
  };
  // an impact star
  P.burst = (ctx, cx, cy, r, k = 1, { color = '#FFD23F', n = 12, inner = 0.55 } = {}) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, rr = i % 2 ? r * inner : r; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(rr, 0); }
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  };
  P.arrow = (ctx, x0, y0, x1, y1, { color = '#E5484D', lw = 34, head = 70 } = {}) => {
    const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(a);
    P.fillRR(ctx, 0, -lw / 2, Math.max(0, len - head * 0.8), lw, lw / 2, color);
    P.poly(ctx, [[len, 0], [len - head, -head * 0.75], [len - head, head * 0.75]], color);
    ctx.restore();
  };
  // a speech bubble with text
  P.bubble = (ctx, x, y, w, h, str, { k = 1, tail = [-0.3, 0.6], bg = '#FFFFFF', fg = '#22252F', size = 64 } = {}) => {
    if (k <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
    P.fillRR(ctx, -w / 2, -h / 2, w, h, h * 0.35, bg);
    P.poly(ctx, [[w * tail[0] - 30, h / 2 - 4], [w * tail[0] + 30, h / 2 - 4], [w * tail[0] - 10, h / 2 + h * tail[1]]], bg);
    ctx.restore();
    P.text(ctx, str, 0, 4, { size, color: fg, maxW: w * 0.86 });
    ctx.restore();
  };

  // ---------- buildings ----------
  // a government building with a flag. (cx, y) = the ground under its centre. Width ≈ 760·s.
  P.building = (ctx, cx, y, s = 1, { t = 0 } = {}) => {
    ctx.save(); ctx.translate(cx, y); ctx.scale(s, s);
    P.fillRR(ctx, -400, -40, 800, 40, 4, '#D9D2C3');
    P.fillRR(ctx, -380, -330, 760, 290, 6, '#F1EBDD');
    P.fillRR(ctx, -390, -350, 780, 28, 4, '#DCD3C1');
    for (let i = 0; i < 9; i++) P.fillRR(ctx, -350 + i * 86, -310, 30, 260, 6, '#E2DACA');
    // central tower
    P.fillRR(ctx, -110, -560, 220, 230, 4, '#F1EBDD');
    P.poly(ctx, [[-130, -560], [0, -680], [130, -560]], '#C9BFAE');
    P.fillRR(ctx, -60, -520, 120, 150, 60, '#B8C6D3');
    P.fillRR(ctx, -70, -170, 140, 130, 10, '#8C6B4F');
    // flag (Japan): white field, red disc, waving
    P.stroke(ctx, [[0, -680], [0, -830]], '#8D8F98', 8);
    ctx.save(); ctx.translate(4, -826);
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (let x = 0; x <= 150; x += 10) ctx.lineTo(x, 6 * Math.sin(x / 30 - t * 5) * (x / 150));
    for (let x = 150; x >= 0; x -= 10) ctx.lineTo(x, 100 + 6 * Math.sin(x / 30 - t * 5) * (x / 150));
    ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    P.circle(ctx, 75, 50 + 3 * Math.sin(75 / 30 - t * 5) * 0.5, 30, '#D7263D');
    ctx.restore();
    ctx.restore();
  };

  // a shop front with an awning. (x, y) = top-left; w × h
  P.shopFront = (ctx, x, y, w, h, { awning = ['#E5484D', '#FFFFFF'], crack = 0 } = {}) => {
    P.fillRR(ctx, x, y, w, h, 0, '#F3E3CC');
    P.fillRR(ctx, x + 40, y + 150, w - 80, h - 170, 8, '#BFE0EE');
    ctx.save(); ctx.globalAlpha = 0.35; P.poly(ctx, [[x + 120, y + 150], [x + 200, y + 150], [x + 80, y + h - 20], [x + 40, y + h - 20], [x + 40, y + 300]], '#FFFFFF'); ctx.restore();
    const n = 8, sw = w / n;
    for (let i = 0; i < n; i++) { P.poly(ctx, [[x + i * sw, y + 40], [x + (i + 1) * sw, y + 40], [x + (i + 1) * sw + 10, y + 130], [x + i * sw + 10, y + 130]], awning[i % 2]); }
    P.fillRR(ctx, x, y + 120, w + 10, 22, 6, G.tint(awning[0], -0.2));
    if (crack > 0) {
      ctx.save(); ctx.globalAlpha = crack; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      const cx = x + w * 0.55, cy = y + h * 0.62;
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90); ctx.lineTo(cx + Math.cos(a + 0.15) * 190, cy + Math.sin(a + 0.15) * 190); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, 60, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  };

  // ---------- people ----------
  // presets for Ch.person (the engine's character): pass P.STYLES.grandpa as `style`
  P.STYLES = {
    grandpa: { skin: '#F2CBA8', hair: '#E9E7E2', hairStyle: 'short', glasses: 'round', glassesColor: '#3A3A3A', outfit: 'shirt', shirt: '#7FA7C9', collar: '#FFFFFF', bottoms: 'pants', shorts: '#4F5A73', build: 'slim', shoes: '#3B3B3B' },
    grandma: { skin: '#F4D0B0', hair: '#DEDBD5', hairStyle: 'bun', glasses: 'none', outfit: 'shirt', shirt: '#E7A1A8', collar: '#FFFFFF', bottoms: 'skirt', shorts: '#6C5B7B', build: 'slim', shoes: '#5A4A3A' },
    officer: { skin: '#EFC39E', hair: '#2A2A2A', hairStyle: 'short', glasses: 'none', outfit: 'shirt', shirt: '#5D7FB0', collar: '#2E3E66', bottoms: 'pants', shorts: '#2E3E66', headwear: 'cap', headwearColor: '#24345C', build: 'regular', shoes: '#1E1E1E' },
    young: { skin: '#F0C7A2', hair: '#2C2420', hairStyle: 'quiff', glasses: 'none', outfit: 'hoodie', shirt: '#3C7DD9', bottoms: 'pants', shorts: '#3A3F52', build: 'regular' },
  };
  P.person = (ctx, o) => Ch.person(ctx, { pose: 'stand', s: 1, ...o, style: typeof o.style === 'string' ? P.STYLES[o.style] : o.style });

  // a simple pictogram person (for "one in three" grids). old = grey hair + a cane
  P.figure = (ctx, cx, cy, s = 1, { color = '#9AA6B8', old = false, k = 1 } = {}) => {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    P.circle(ctx, 0, -120, 44, color);
    P.fillRR(ctx, -58, -66, 116, 130, 48, color);
    if (old) {
      ctx.save(); ctx.globalAlpha = k;
      ctx.beginPath(); ctx.arc(0, -128, 46, Math.PI * 1.05, Math.PI * 1.95); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      P.stroke(ctx, [[70, -30], [76, 70]], '#FFFFFF', 10);
      ctx.beginPath(); ctx.arc(56, -30, 14, Math.PI, 0); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 10; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  };

  globalThis.P = P;
})();
