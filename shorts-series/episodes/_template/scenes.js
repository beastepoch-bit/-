// Drawn scenes for this episode: SCENES[name] = { cam, draw(ctx, s) }.
// ctx is the 1080 × 1180 picture; s.lt = seconds into the scene, s.u = 0→1, s.on('event') = 0→1 pop.
// The drawing kit is in lib/props.js (P.sky, P.carSide, P.mark, P.person, P.badge, P.text…).
(function () {
  const P = globalThis.P, W = 1080, H = 1180;
  const SC = {};
  SC.example = { cam: { from: 1.0, to: 1.08 }, draw(ctx, s) {
    P.sky(ctx, W, H, '#8FD0EE', '#E6F6FC');
    P.roadSide(ctx, W, 880, 300, s.lt * 400);
    P.carSide(ctx, 540, 1020, 1.2, { wheel: s.lt * 6, mark: s.on('mark', 0.3) });
  } };
  globalThis.SCENES = SC;
})();
