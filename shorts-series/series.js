// SERIES SETTINGS — one look and one voice for every episode of the series.
// An episode (episodes/<slug>/script.js) can override `voice`, `music` or `timing` for itself.
(function () {
  const SERIES = {
    // the episode `node song.js` builds when the EPISODE environment variable is not set
    episode: 'ep01-japan-drivers',

    format: '9:16', // 1080×1920: YouTube Shorts, Reels, TikTok
    fps: 30,

    // RHVoice (offline). Russian voices: Aleksandr-hq (default), Artemiy, Mikhail, Pavel,
    // Irina, Elena, Anna, Tatiana, Victoria… rate/pitch go from -1 to 1 (0 = the voice's default).
    voice: { voice: 'Aleksandr-hq', rate: 0.32, pitch: 0 },

    // seconds: silence before the first word, minimum pause between lines, music after the last word
    timing: { lead: 0.35, gap: 0.1, tail: 1.2 },

    // the background bed: a lo-fi groove (synthesized, no samples), ducked under the voice
    music: { genre: 'lofi', bpm: 88, offset: 0, gain: 1, duck: 0.62, lufs: -14 },

    // the frame: the illustration fills the top `artH` px, the bottom is the same picture blurred
    layout: { artH: 1180, blur: 34, bottomDim: 0.18 },

    // one word at a time, like the reference video (Oswald Bold, white with a black outline)
    captions: {
      y: 1176, // the baseline sits on the seam between the picture and the blurred band
      size: 148, // px; long words shrink to fit maxW
      maxW: 960,
      color: '#FFFFFF',
      stroke: '#000000',
      strokeW: 18,
      shadow: { x: 5, y: 9, color: 'rgba(0,0,0,0.85)' },
      pop: 0.1, // seconds of the scale-in when a word appears
      highlight: '#FFD23F', // colour for words written *like this* in the script
    },

    // text at the bottom of the frame (a channel name, a handle). null = none
    watermark: null,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SERIES; else globalThis.SERIES = SERIES;
})();
