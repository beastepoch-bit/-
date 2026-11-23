// EPISODE 1 SCENES — one drawing per script line, in the 1080 × 1180 picture above the captions.
// s = { t, lt (seconds into the scene), u (0→1 through it), dur, ev (event times), since(name),
//       on(name, d) (0→1 pop as the event's word is said), W, H }.
// The caption sits on the bottom edge (y ≈ 1100–1250): keep faces and key objects above y ≈ 1040.
(function () {
  const U = globalThis.U, P = globalThis.P, C = globalThis.P.C;
  const { clamp, lerp, ease } = U;
  const W = 1080, H = 1180;
  const SC = {};

  // ---------- 1. Японцы живут дольше почти всех на планете — в среднем 84 года ----------
  SC.hook = { cam: { from: 1.0, to: 1.08, y: 0.45 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#FFD9B8', '#FFF3E6');
    P.sun(ctx, 540, 470, 250 + 6 * Math.sin(s.t * 2));
    // Mt Fuji
    P.poly(ctx, [[60, 840], [430, 380], [650, 380], [1020, 840]], '#7E8FB8');
    P.poly(ctx, [[360, 468], [430, 380], [650, 380], [720, 468], [660, 500], [600, 470], [540, 505], [480, 470], [420, 500]], '#FFFFFF');
    P.hills(ctx, W, 860, '#9CCB7E', { amp: 30, wave: 700, seed: 2 });
    P.hills(ctx, W, 940, '#7FB86A', { amp: 24, wave: 520, seed: 5 });
    // sakura branch, top left
    ctx.save(); P.stroke(ctx, [[-20, 120], [180, 170], [330, 140]], '#6B4A3A', 22); P.stroke(ctx, [[150, 165], [230, 250]], '#6B4A3A', 14); ctx.restore();
    for (let i = 0; i < 16; i++) { const a = U.hash(1, i) * 340, b = 90 + U.hash(2, i) * 200; P.circle(ctx, a, b, 22 + 12 * U.hash(3, i), i % 3 ? C.sakura : C.sakura2); }
    // the couple
    const sway = Math.sin(s.t * 2.4) * 0.03;
    P.person(ctx, { x: 390, y: 1080, s: 1.38, style: 'grandma', mouth: 'smile', eyes: 'happy', gesture: null, rot: -sway, handR: [120, -330] });
    P.person(ctx, { x: 680, y: 1080, s: 1.45, style: 'grandpa', mouth: 'grin', eyes: 'happy', gesture: 'wave', rot: sway });
    P.petals(ctx, s.t, W, H, { n: 22, seed: 4 });
    // 84 years
    const k = s.on('age', 0.45);
    P.burst(ctx, 845, 250, 190 * k, 1, { color: '#FFD23F', n: 14 });
    P.badge(ctx, 845, 250, 140, '84', { k, sub: 'года', bg: '#E5484D' });
  } };

  // ---------- 2. Поэтому почти каждый третий японец уже старше 65 ----------
  SC.third = { cam: { from: 1.02, to: 1.08 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#2E4A7D', '#4C6FA8');
    const k = s.on('third', 0.4);
    const cols = [230, 540, 850], rows = [380, 700, 1020];
    const hi = [[0, 2], [1, 0], [2, 1]];
    rows.forEach((ry, r) => cols.forEach((cx, c) => {
      const isOld = hi.some(([a, b]) => a === r && b === c);
      const kk = isOld ? clamp(s.since('third') / 0.35 - r * 0.25, 0, 1) : 0;
      const sc = 1.15 * (1 + 0.18 * ease.outBack(kk) * (kk < 1 ? 1 : 1));
      if (isOld && kk > 0) P.circle(ctx, cx, ry - 70, 150 * ease.outBack(kk), 'rgba(255,210,63,0.22)');
      P.figure(ctx, cx, ry, sc, { color: isOld && kk > 0 ? '#FFD23F' : '#8FA3C4', old: isOld && kk > 0, k: kk });
    }));
    // "1 из 3" tag
    P.withPop(ctx, 540, 120, k, (c) => { P.fillRR(c, -170, -58, 340, 116, 58, '#FFD23F'); P.text(c, '1 из 3', 0, 4, { size: 84, color: '#22252F' }); });
  } };

  // ---------- 3. Но у этого есть неожиданный минус ----------
  SC.minus = { cam: { from: 1.0, to: 1.06, y: 0.4 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#3B2E5A', '#E07A5F');
    // perspective road to the horizon
    const hy = 560;
    P.poly(ctx, [[0, hy], [W, hy], [W, H], [0, H]], '#5B4A6B');
    P.poly(ctx, [[500, hy], [580, hy], [1180, H], [-100, H]], '#3F3F52');
    for (let i = 0; i < 8; i++) {
      const z = ((i + s.t * 1.6) % 8) / 8, z2 = Math.min(1, z + 0.06);
      const y0 = hy + (H - hy) * z * z, y1 = hy + (H - hy) * z2 * z2;
      const w0 = 6 + 40 * z * z, w1 = 6 + 40 * z2 * z2;
      P.poly(ctx, [[540 - w0 / 2, y0], [540 + w0 / 2, y0], [540 + w1 / 2, y1], [540 - w1 / 2, y1]], '#F4E3B5');
    }
    // the sign drops in on "минус"
    const since = s.since('minus');
    const drop = since < 0 ? -900 : -900 * Math.max(0, 1 - ease.outBounce(clamp(since / 0.55, 0, 1)));
    const [sx, sy] = P.shake(since - 0.12, 16);
    ctx.save(); ctx.translate(sx, sy + drop);
    P.fillRR(ctx, 526, 470, 28, 640, 8, '#9AA0AE');
    P.warnSign(ctx, 540, 420, 260, 1);
    ctx.restore();
  } };

  // ---------- 4. Миллионы пенсионеров продолжают водить машину — даже после 75 ----------
  SC.driving = { cam: { from: 1.0, to: 1.06, y: 0.6 }, draw(ctx, s) {
    const v = 520; // px per second the world scrolls
    const x = s.lt * v;
    P.sky(ctx, W, H, '#8FD0EE', '#E6F6FC');
    P.cloud(ctx, 900 - ((x * 0.08) % 1400), 200, 1.2); P.cloud(ctx, 1500 - ((x * 0.08) % 1400), 300, 0.9);
    P.hills(ctx, W, 640, '#A9D88E', { amp: 60, wave: 900, off: x * 0.15, seed: 1 });
    P.hills(ctx, W, 760, '#86C474', { amp: 40, wave: 600, off: x * 0.35, seed: 3 });
    // poles
    for (let i = 0; i < 4; i++) { const px = ((i * 420 - x * 0.7) % 1680 + 1680) % 1680 - 200; P.fillRR(ctx, px, 520, 16, 340, 6, '#8C7B6B'); P.fillRR(ctx, px - 40, 540, 96, 12, 6, '#8C7B6B'); }
    P.roadSide(ctx, W, 860, 320, x);
    const bob = 3 * Math.sin(s.t * 18);
    P.carSide(ctx, 540, 1010, 1.25, { color: '#F3E6D2', wheel: (x / 62) * 1.0 / 1.25, mark: 1, bob });
    // speed lines
    ctx.save(); ctx.globalAlpha = 0.5; for (let i = 0; i < 4; i++) P.fillRR(ctx, 60 + ((i * 97 + s.lt * 900) % 200), 760 + i * 46, 110, 8, 4, '#FFFFFF'); ctx.restore();
    const k = s.on('age', 0.45);
    P.badge(ctx, 820, 250, 135, '75+', { k, bg: '#E5484D' });
  } };

  // ---------- 5. А с возрастом реакция замедляется, зрение слабеет ----------
  SC.slower = { cam: { from: 1.0, to: 1.05 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#DCEAF2', '#BFD6E4');
    P.fillRR(ctx, 0, 860, W, 400, 0, '#A9C2D3');
    const kR = s.on('reaction', 0.4), kV = s.on('vision', 0.4);
    // grandpa, squinting more as the line goes on
    const squint = s.since('vision') > 0;
    P.person(ctx, { x: 300, y: 1290, s: 2.05, style: 'grandpa', eyes: squint ? 'sleep' : 'normal', brows: 'worried', mouth: squint ? 'wavy' : 'flat', look: 0.4, headRot: squint ? -0.06 : 0, sweat: squint ? 0.6 : 0 });
    // reaction: a stopwatch whose hand crawls
    P.withPop(ctx, 790, 270, kR, (c) => {
      const a = 0.4 + Math.max(0, s.since('reaction')) * 0.5;
      P.stopwatch(c, 0, 0, 140, a);
      P.fillRR(c, -110, 160, 220, 60, 30, '#2B3A67'); P.text(c, 'реакция', 0, 191, { size: 38, color: '#FFFFFF', weight: 500 });
    });
    // vision: the eye chart goes blurry
    P.withPop(ctx, 790, 790, kV, (c) => {
      const b = clamp(s.since('vision') / 1.0, 0, 1) * 7;
      P.eyeChart(c, -170, -230, 340, 420, b);
    });
  } };

  // ---------- 6. и аварий с пожилыми за рулём становилось всё больше ----------
  SC.crash = { cam: { from: 1.06, to: 1.0 }, draw(ctx, s) {
    const since = s.since('crash');
    const [sx, sy] = P.shake(since, 18, 7);
    ctx.save(); ctx.translate(sx, sy);
    P.sky(ctx, W, H, '#D6E4EE', '#F0F4F7');
    P.fillRR(ctx, 0, 940, W, 300, 0, '#8E939E');
    P.shopFront(ctx, 300, 200, 760, 740, { crack: clamp(since / 0.15, 0, 1) });
    // car nose in the window
    P.carSide(ctx, 300, 1020, 1.15, { color: '#F2A7B5', wheel: 0, mark: 1 });
    P.burst(ctx, 590, 760, 120, P.pop(since, 0.25), { color: '#FFD23F' });
    // a little smoke
    for (let i = 0; i < 5; i++) { const ph = (s.lt * 0.6 + i / 5) % 1; P.circle(ctx, 560 + i * 18 + ph * 40, 700 - ph * 260, 30 + ph * 50, `rgba(255,255,255,${0.5 * (1 - ph)})`); }
    // hazard triangle on the road
    P.warnSign(ctx, 120, 960, 60, 1);
    ctx.restore();
    // more and more: a rising arrow
    const k = clamp((s.u - 0.35) / 0.4, 0, 1);
    if (k > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 3);
      P.fillRR(ctx, 70, 120, 300, 300, 40, 'rgba(255,255,255,0.92)');
      for (let i = 0; i < 4; i++) P.fillRR(ctx, 110 + i * 62, 380 - (60 + i * 55) * ease.outCubic(k), 44, (60 + i * 55) * ease.outCubic(k), 8, i === 3 ? '#E5484D' : '#F2A0A3');
      P.arrow(ctx, 110, 330, 110 + 230 * ease.outCubic(k), 330 - 170 * ease.outCubic(k), { color: '#E5484D', lw: 20, head: 50 });
      ctx.restore();
    }
  } };

  // ---------- 7. Что придумали японские власти? ----------
  SC.question = { cam: { from: 1.0, to: 1.08, y: 0.5 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#7EC3EA', '#E3F4FC');
    P.cloud(ctx, 200, 220, 1.1); P.cloud(ctx, 880, 160, 0.8);
    P.fillRR(ctx, 0, 980, W, 300, 0, '#9FCB86');
    P.fillRR(ctx, 0, 980, W, 30, 0, '#88B872');
    P.building(ctx, 540, 1000, 1.1, { t: s.t });
    const k = s.on('q', 0.45);
    P.question(ctx, 880, 330, 340, k, { rot: 0.12 });
    P.question(ctx, 190, 420, 200, s.on('q', 0.6) * 0.9, { rot: -0.18 });
  } };

  // ---------- 8. Сначала — особый знак на машину пожилого водителя ----------
  SC.sticker = { cam: { from: 1.0, to: 1.12, x: 0.66, y: 0.52 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#C9CED6', '#E9ECF0');
    P.fillRR(ctx, 0, 0, W, 420, 0, '#B9BFC9');
    for (let i = 0; i < 6; i++) P.fillRR(ctx, i * 200 - 40, 60, 120, 260, 10, '#CDD2DA');
    P.fillRR(ctx, 0, 900, W, 400, 0, '#7D828D');
    P.fillRR(ctx, 0, 1040, W, 14, 0, '#F2F2F2');
    const since = s.since('sticker');
    const k = since < 0 ? 0 : 1 + 0.9 * Math.max(0, 1 - ease.outCubic(clamp(since / 0.16, 0, 1))) * (since < 0.16 ? 1 : 0) - 0.08 * Math.sin(clamp((since - 0.16) / 0.3, 0, 1) * Math.PI);
    P.carRear(ctx, 540, 1120, 1.42, { color: '#2F3341', mark: k > 0 ? k : 0, markRot: -0.05 });
    // a flash ring as it slaps on
    if (since > 0 && since < 0.4) {
      ctx.save(); ctx.globalAlpha = 1 - since / 0.4; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(540 + 175 * 1.42, 1120 - 340 * 1.42, 80 + since * 500, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  } };

  // ---------- 9. Подрезать такую машину или прижиматься к ней нельзя — за это штраф ----------
  SC.nocut = { cam: false, draw(ctx, s) {
    ctx.fillStyle = '#7FB874'; ctx.fillRect(0, 0, W, H);
    P.fillRR(ctx, 150, 0, 780, H, 0, C.road);
    P.fillRR(ctx, 150, 0, 16, H, 0, '#F4F1E8'); P.fillRR(ctx, 914, 0, 16, H, 0, '#F4F1E8');
    const scroll = s.lt * 700;
    for (let y = -200 + (scroll % 200); y < H; y += 200) P.fillRR(ctx, 532, y, 16, 110, 6, '#F4F1E8');
    for (let i = 0; i < 6; i++) { const y = ((i * 260 + scroll * 1.0) % 1560) - 200; P.circle(ctx, 70, y, 46, '#5E9E58'); P.circle(ctx, 1010, y + 130, 46, '#5E9E58'); }
    // the elderly driver's car, steady in the right lane
    P.carTop(ctx, 735, 620, 1.35, { color: '#F3E6D2', mark: 1 });
    // the other car comes up and crowds it…
    const a = s.since('approach'), f = s.since('fine');
    let y = 1400, x = 345, rot = 0;
    if (a > 0) { const k = ease.outCubic(clamp(a / 1.1, 0, 1)); y = lerp(1400, 700, k); x = lerp(345, 470, clamp((a - 0.6) / 0.8, 0, 1)); rot = 0.18 * Math.sin(clamp((a - 0.6) / 0.8, 0, 1) * Math.PI * 0.5); }
    if (f > 0) { const k = ease.inOutQuad(clamp(f / 0.9, 0, 1)); y += 380 * k; x = lerp(x, 345, k); rot *= 1 - k; }
    P.carTop(ctx, x, y, 1.35, { color: '#E5484D', rot, blink: a > 0.5 && f < 0 ? (Math.sin(s.t * 18) > 0 ? 1 : 0) : 0 });
    if (a > 0.6 && f < 0) { ctx.save(); ctx.globalAlpha = 0.9; P.text(ctx, '!', 610, y - 40, { size: 120, color: '#FFD23F', stroke: '#22252F', strokeW: 12 }); ctx.restore(); }
    // …and gets fined
    const [sx, sy] = P.shake(f, 10);
    ctx.save(); ctx.translate(sx, sy);
    P.stamp(ctx, 540, 300, 'ШТРАФ', P.pop(f, 0.22, 3), { size: 150, rot: -0.1 });
    ctx.restore();
  } };

  // ---------- 10. Но многим пенсионерам не понравилось, что их так выделяют ----------
  SC.outcast = { cam: { from: 1.0, to: 1.06, y: 0.45 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#B7D7E8', '#E8F2F7');
    P.fillRR(ctx, 0, 0, W, 700, 0, '#E7DCCB');
    for (let i = 0; i < 5; i++) P.fillRR(ctx, 60 + i * 210, 120, 150, 240, 8, '#C7D9E3');
    P.fillRR(ctx, 0, 700, W, 600, 0, '#9DA3AE');
    P.carSide(ctx, 700, 960, 1.0, { color: '#BFE0D3', driver: false, mark: 1 });
    const fr = s.since('frown') > 0;
    // a younger man points at the sticker
    P.person(ctx, { x: 215, y: 1090, s: 1.3, style: 'young', gesture: 'point', mouth: 'grin', look: 0.6 });
    // grandpa, arms crossed, not amused
    P.person(ctx, { x: 640, y: 1100, s: 1.42, style: 'grandpa', crossArms: true, brows: fr ? 'determined' : 'worried', mouth: fr ? 'wavy' : 'flat', look: -0.6, headRot: fr ? 0.05 : 0 });
    // a little storm cloud
    const k = s.on('frown', 0.4);
    P.withPop(ctx, 650, 220, k, (c) => {
      if (Math.sin(s.t * 9) > 0.2) P.poly(c, [[-14, 30], [26, 30], [6, 70], [32, 70], [-16, 140], [-2, 88], [-28, 88]], '#FFD23F');
      P.cloud(c, 0, 0, 1.2, '#6B7385');
    });
  } };

  // ---------- 11. Тогда предложили другое: сдать права добровольно ----------
  SC.handover = { cam: { from: 1.0, to: 1.07, y: 0.5 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#EADFCB', '#E0D1B8');
    // a poster on the wall
    P.fillRR(ctx, 390, 130, 300, 380, 14, '#FFFFFF');
    P.fillRR(ctx, 410, 150, 260, 90, 10, '#2FB57A');
    ctx.save(); ctx.font = '700 52px "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif'; ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('免許返納', 540, 197); ctx.restore();
    P.mark(ctx, 540, 330, 120, 1);
    for (let i = 0; i < 3; i++) P.fillRR(ctx, 430, 420 + i * 26, 220, 12, 6, '#D5D0C6');
    const h = s.since('hand');
    const k = ease.inOutCubic(clamp(h / 0.8, 0, 1));
    const cx = lerp(330, 750, k), cy = 800 - 90 * Math.sin(k * Math.PI);
    // grandpa (left) and the officer (right), standing behind the counter
    P.person(ctx, { x: 250, y: 1240, s: 1.55, style: 'grandpa', mouth: k > 0.9 ? 'smile' : 'flat', eyes: k > 0.9 ? 'happy' : 'normal', look: 0.5,
      handR: k < 0.5 ? [(cx - 250) / 1.55, (cy + 30 - 1240) / 1.55] : undefined });
    P.person(ctx, { x: 830, y: 1240, s: 1.55, style: 'officer', mouth: 'smile', look: -0.5,
      handL: k > 0.5 ? [(cx - 830) / 1.55, (cy + 30 - 1240) / 1.55] : undefined });
    // the licence travels from one hand to the other
    P.card(ctx, cx - 110, cy - 70, 220, { rot: -0.1 + 0.2 * k });
    // counter
    P.fillRR(ctx, -20, 840, W + 40, 60, 10, C.wood);
    P.fillRR(ctx, 0, 890, W, 400, 0, C.wood2);
    for (let i = 0; i < 6; i++) P.fillRR(ctx, 40 + i * 180, 930, 140, 200, 10, G.tint(C.wood2, 0.08));
  } };

  // ---------- 12. А взамен — скидки: на такси, автобусы, в магазинах и даже в ресторанах ----------
  SC.perks = { cam: { from: 1.0, to: 1.04 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#FFE08A', '#FFC94D');
    // sun rays
    ctx.save(); ctx.translate(540, 600); ctx.rotate(s.t * 0.15); ctx.globalAlpha = 0.18;
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); P.poly(ctx, [[0, 0], [-90, -1100], [90, -1100]], '#FFFFFF'); }
    ctx.restore();
    // "А взамен…": the certificate you get for your licence, until the discounts take over
    const out = s.on('taxi', 0.3, ease.inCubic);
    if (out < 1) {
      ctx.save(); ctx.globalAlpha = 1 - out;
      P.withPop(ctx, 540, 560, P.pop(s.lt - 0.05, 0.4) * (1 - 0.3 * out), (c) => {
        P.card(c, -300, -190, 600, { band: '#3C7DD9', title: '運転経歴証明書', rot: -0.06 });
        P.badge(c, 250, -230, 120, '−%', { bg: '#E5484D', k: P.pop(s.lt - 0.35, 0.35) });
      });
      ctx.restore();
    }
    const tiles = [['taxi', 290, 330], ['bus', 790, 330], ['shop', 290, 815], ['food', 790, 815]];
    for (const [name, x, y] of tiles) {
      const k = s.on(name, 0.4);
      P.withPop(ctx, x, y, k, (c) => {
        c.save(); c.shadowColor = 'rgba(120,70,0,0.25)'; c.shadowBlur = 30; c.shadowOffsetY = 12;
        P.fillRR(c, -230, -220, 460, 440, 40, '#FFFFFF'); c.restore();
        if (name === 'taxi') P.taxi(c, 0, 120, 0.68);
        if (name === 'bus') P.bus(c, 0, 120, 0.62);
        if (name === 'shop') P.bag(c, 0, 150, 0.85);
        if (name === 'food') P.ramen(c, 0, 165, 0.82, s.t);
        P.fillRR(c, 90, -205, 130, 76, 38, '#E5484D');
        P.text(c, '−%', 155, -165, { size: 50, color: '#FFFFFF' });
      });
    }
  } };

  // ---------- 13. И это сработало ----------
  SC.worked = { cam: { from: 1.08, to: 1.0 }, draw(ctx, s) {
    ctx.fillStyle = P.rad(ctx, 540, 560, 50, 900, [[0, '#4ED79A'], [1, '#14855A']]); ctx.fillRect(0, 0, W, H);
    const since = s.since('check');
    ctx.save(); ctx.translate(540, 560); ctx.rotate(s.t * 0.3); ctx.globalAlpha = 0.15;
    for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); P.poly(ctx, [[0, 0], [-60, -1000], [60, -1000]], '#FFFFFF'); }
    ctx.restore();
    P.check(ctx, 540, 560, 250, P.pop(since, 0.35, 2.6), { bg: '#FFFFFF', fg: '#1E9E68' });
    // confetti from the check
    if (since > 0) {
      for (let i = 0; i < 40; i++) {
        const a = U.hash(7, i) * Math.PI * 2, v = 500 + 600 * U.hash(8, i), tt = since;
        const x = 540 + Math.cos(a) * v * tt, y = 560 + Math.sin(a) * v * tt + 900 * tt * tt;
        ctx.save(); ctx.translate(x, y); ctx.rotate(tt * 8 + i);
        P.fillRR(ctx, -12, -6, 24, 12, 3, ['#FFD23F', '#FFFFFF', '#E5484D', '#3C7DD9'][i % 4]);
        ctx.restore();
      }
    }
  } };

  // ---------- 14. Только в 2019 году права сдали больше 600 000 человек ----------
  const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  SC.record = { cam: { from: 1.0, to: 1.05 }, draw(ctx, s) {
    ctx.fillStyle = P.rad(ctx, 540, 520, 80, 1000, [[0, '#33477E'], [1, '#141B33']]); ctx.fillRect(0, 0, W, H);
    // a growing pile of licences
    const prog = clamp(s.since('count') > 0 ? 1 : (s.lt - 0.3) / Math.max(0.3, s.ev.count - s.t0 - 0.3), 0, 1);
    const n = Math.floor(ease.inQuad(prog) * 22);
    for (let i = 0; i < n; i++) {
      const x = 120 + U.hash(11, i) * 600, y = 1080 - i * 11 - U.hash(12, i) * 10;
      P.card(ctx, x, y - 140, 230, { rot: (U.hash(13, i) - 0.5) * 0.5 });
    }
    P.withPop(ctx, 540, 170, P.pop(s.lt, 0.3), (c) => { P.fillRR(c, -150, -62, 300, 124, 30, '#FFD23F'); P.text(c, '2019', 0, 4, { size: 96, color: '#22252F' }); });
    const val = 600000 * ease.outCubic(prog);
    const k = s.on('count', 0.3);
    const sc = 1 + 0.15 * Math.sin(clamp(s.since('count') / 0.3, 0, 1) * Math.PI);
    ctx.save(); ctx.translate(540, 420); ctx.scale(sc, sc);
    P.text(ctx, fmt(val), 0, 0, { size: 200, color: k > 0 ? '#FFD23F' : '#FFFFFF', stroke: '#141B33', strokeW: 16 });
    ctx.restore();
    P.text(ctx, 'прав сдали за год', 540, 585, { size: 60, color: '#C9D4F2', weight: 500 });
  } };

  // ---------- 15. А аварий с пожилыми водителями стало заметно меньше, чем десять лет назад ----------
  SC.down = { cam: { from: 1.0, to: 1.05 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#F4F7FB', '#E2EAF3');
    const base = 930;
    P.fillRR(ctx, 120, base, 840, 8, 4, '#22252F');
    const g = ease.outCubic(clamp(s.lt / 0.7, 0, 1));
    const g2 = ease.outCubic(clamp((s.lt - 0.3) / 0.7, 0, 1));
    const h1 = 620 * g, h2 = lerp(620, 380, ease.inOutCubic(clamp(s.since('down') / 0.8, 0, 1))) * g2;
    P.fillRR(ctx, 210, base - h1, 260, h1, 24, '#E5484D');
    P.fillRR(ctx, 610, base - h2, 260, h2, 24, '#2FB57A');
    P.text(ctx, '10 лет назад', 340, base + 60, { size: 52, color: '#22252F', weight: 500 });
    P.text(ctx, 'сейчас', 740, base + 60, { size: 52, color: '#22252F', weight: 500 });
    // little crashed-car icons on the bars
    P.carSide(ctx, 340, base - h1 + 130, 0.32, { color: '#FFFFFF', driver: false });
    if (h2 > 140) P.carSide(ctx, 740, base - h2 + 130, 0.32, { color: '#FFFFFF', driver: false });
    if (s.since('down') > 0.02) P.arrow(ctx, 520, 200, 520 + 260 * ease.outCubic(clamp(s.since('down') / 0.6, 0, 1)), 200 + 240 * ease.outCubic(clamp(s.since('down') / 0.6, 0, 1)), { color: '#2FB57A', lw: 40, head: 90 });
  } };

  // ---------- 16. Как думаете, у нас бы такое сработало? ----------
  SC.cta = { cam: { from: 1.0, to: 1.06, y: 0.45 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#FFD9B8', '#FFEFE0');
    P.sun(ctx, 830, 330, 150);
    P.hills(ctx, W, 820, '#9CCB7E', { amp: 30, wave: 700, seed: 2 });
    // bench
    P.fillRR(ctx, 180, 840, 720, 40, 12, C.wood);
    P.fillRR(ctx, 180, 760, 720, 34, 12, C.wood2);
    P.fillRR(ctx, 220, 880, 30, 180, 8, '#5A4A3A'); P.fillRR(ctx, 830, 880, 30, 180, 8, '#5A4A3A');
    P.person(ctx, { x: 420, y: 850, s: 1.25, pose: 'sit', style: 'grandpa', gesture: 'think', eyes: 'normal', brows: 'up', mouth: 'smirk', look: 0.6, lookY: -0.4 });
    P.person(ctx, { x: 680, y: 850, s: 1.2, pose: 'sit', style: 'grandma', eyes: 'happy', mouth: 'smile', look: -0.5 });
    P.petals(ctx, s.t, W, H, { n: 14, seed: 9 });
    P.bubble(ctx, 560, 300, 520, 220, 'А у нас?', { k: P.pop(s.lt - 0.1, 0.35), tail: [-0.15, 0.5], size: 96 });
    P.question(ctx, 880, 180, 180, s.on('q', 0.4), { rot: 0.15 });
  } };

  globalThis.SCENES = SC;
})();
