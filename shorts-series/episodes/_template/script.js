// EPISODE TEMPLATE — copy this folder to episodes/<your-slug>/, set `slug` to the folder name,
// then build it with ./make.sh <your-slug>. See README.md for the text markup.
(function () {
  const EPISODE = {
    slug: '_template',
    title: 'Название эпизода',
    // voice: { rate: 0.4 },          // override series.js for this episode only
    // music: { genre: 'chiptune', bpm: 140 },
    lines: [
      { scene: { type: 'text', title: 'Факт дня', sub: 'короткая подводка', bg: '#2B3A67' },
        text: 'Знаете ли вы, что в~Японии живут дольше всех?' },
      { scene: { type: 'stat', value: '84', label: 'года', note: 'средняя продолжительность жизни' },
        text: 'В~среднем — {84|восемьдесят четыре} года.',
        events: [{ name: 'pop', word: '84', fx: 'pop' }] },
      // your own picture from assets/ (only images you have the rights to):
      // { scene: { type: 'image', src: 'photo.jpg', to: { zoom: 1.2, x: 0.6, y: 0.4 } }, text: '…' },
      // a drawn scene from scenes.js:
      { scene: 'example', text: 'А это сцена, нарисованная кодом.', events: [{ name: 'mark', word: 'нарисованная', fx: 'stamp' }] },
      { scene: { type: 'text', title: 'А вы как думаете?', bg: '#2FB57A', color: '#FFFFFF' },
        text: 'Пишите в~комментариях!' },
    ],
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = EPISODE; else globalThis.EPISODE = EPISODE;
})();
